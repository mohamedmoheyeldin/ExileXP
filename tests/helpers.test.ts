import { describe, expect, it } from "vitest";
import { stripAddresses } from "../electron/logSanitize.js";
import { isPatchMismatch, patchOf } from "../src/lib/patch.js";

describe("stripAddresses", () => {
	it("removes an IPv4 address and port but keeps the timestamp", () => {
		expect(
			stripAddresses("2026/12/05 14:29:04 23320562 2caa22f9 [DEBUG Client 1] Connecting to instance server at 203.0.113.7:6112"),
		).toBe("2026/12/05 14:29:04 23320562 2caa22f9 [DEBUG Client 1] Connecting to instance server at <ip>");
	});

	it("removes bracketed and compressed IPv6 addresses", () => {
		expect(stripAddresses("at [2001:db8::1]:6112 and 2001:db8::5")).toBe("at <ip> and <ip>");
	});

	it("leaves ordinary lines alone", () => {
		expect(stripAddresses("Doryani: As expected.")).toBe("Doryani: As expected.");
	});
});

describe("patch comparison", () => {
	it("reduces a game version to major.minor", () => {
		expect(patchOf("0.5.5h")).toBe("0.5");
		expect(patchOf("1.0.0")).toBe("1.0");
		expect(patchOf("v1.2")).toBe("1.2");
		expect(patchOf("unknown")).toBeNull();
	});

	it("warns only when both patches are known and differ", () => {
		expect(isPatchMismatch("0.5", "0.5.5h")).toBe(false);
		expect(isPatchMismatch("0.5", "1.0.0")).toBe(true);
		expect(isPatchMismatch("0.5", null)).toBe(false);
		expect(isPatchMismatch("0.5", "garbage")).toBe(false);
	});
});
