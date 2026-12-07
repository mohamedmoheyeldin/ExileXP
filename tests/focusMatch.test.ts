import { describe, expect, it } from "vitest";
import { classifyForeground, parseForegroundLine } from "../electron/focusMatch.js";

const SELF = new Set([4100, 4101]);

describe("parseForegroundLine", () => {
	it("reads '<pid> <name>'", () => {
		expect(parseForegroundLine("1234 PathOfExileSteam\r")).toEqual({ pid: 1234, name: "PathOfExileSteam" });
	});

	it("reads an unreadable process as '_'", () => {
		expect(parseForegroundLine("0 _")).toEqual({ pid: 0, name: "_" });
	});

	it("reads the window rectangle after a tab", () => {
		expect(parseForegroundLine("1234 PathOfExileSteam	-1920 0 0 1080")).toEqual({
			pid: 1234,
			name: "PathOfExileSteam",
			rect: { x: -1920, y: 0, width: 1920, height: 1080 },
		});
		expect(parseForegroundLine("1234 PathOfExileSteam	0 0 0 0")).toEqual({ pid: 1234, name: "PathOfExileSteam" });
	});

	it("ignores lines that aren't '<pid> <name>'", () => {
		expect(parseForegroundLine("")).toBeNull();
		expect(parseForegroundLine("electron")).toBeNull();
	});
});

describe("classifyForeground", () => {
	it.each(["PathOfExile", "PathOfExileSteam", "PathOfExile2", "PathOfExile_x64Steam"])("treats %s as the game", (name) => {
		expect(classifyForeground({ pid: 999, name }, SELF)).toBe("poe");
	});

	it("treats ExileXP's own process IDs as self", () => {
		expect(classifyForeground({ pid: 4101, name: "electron" }, SELF)).toBe("self");
		expect(classifyForeground({ pid: 4100, name: "ExileXP" }, SELF)).toBe("self");
	});

	// The bug this replaces: any process named "electron" kept the overlay up.
	it("does not treat another Electron app as self", () => {
		expect(classifyForeground({ pid: 777, name: "electron" }, SELF)).toBe("other");
		expect(classifyForeground({ pid: 778, name: "SomeElectronApp" }, SELF)).toBe("other");
	});

	it("treats anything else, including pid 0, as other", () => {
		expect(classifyForeground({ pid: 0, name: "_" }, SELF)).toBe("other");
		expect(classifyForeground({ pid: 555, name: "explorer" }, SELF)).toBe("other");
	});
});
