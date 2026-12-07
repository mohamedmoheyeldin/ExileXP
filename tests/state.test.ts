import { describe, expect, it } from "vitest";
import { migrateFromLocalStorage, normalizeData, slotKey } from "../src/state/appData.js";
import { canCatchUp, catchUpTo, findFirstUncompleted, nextPos, prevPos } from "../src/lib/guideNav.js";
import { compareToArea, compareToTarget, parseLevelRange } from "../src/lib/levels.js";
import { acceleratorFromEvent, displayAccelerator } from "../src/lib/hotkeys.js";
import { baseClassOf } from "../src/data/classes.js";
import { profileForClass } from "../src/data/profiles/index.js";
import { guide } from "../src/data/acts/index.js";
import { formatDuration } from "../src/lib/time.js";

describe("migrateFromLocalStorage", () => {
	const store: Record<string, string> = {
		"poe2-overlay-autodetect": "off",
		"poe2-overlay-characters": JSON.stringify({ Mira: { class: "monk", createdAt: 1 } }),
		"poe2-overlay-active-character": "Mira",
		"poe2-overlay-progress:monk:Mira": JSON.stringify({ t1: true }),
		"poe2-overlay-active-zone-by-act:monk:Mira": JSON.stringify({ act2: 3 }),
		"poe2-overlay-active-act": "act2",
		"poe2-overlay-learned-zone-ids": JSON.stringify({ G9_1: "Riverbank" }),
	};
	const d = migrateFromLocalStorage((k) => store[k] ?? null, Object.keys(store))!;

	it("brings over settings, characters, progress and learned zones", () => {
		expect(d.settings.autodetect).toBe(false);
		expect(d.settings.focusTracking).toBe(true);
		expect(d.settings.activeAct).toBe("act2");
		expect(d.characters.Mira).toEqual({ profile: "monk", createdAt: 1 });
		expect(d.activeCharacter).toBe("Mira");
		expect(d.slots[slotKey("monk", "Mira")]).toEqual({ completed: { t1: true }, zoneByAct: { act2: 3 } });
		expect(d.learnedZones).toEqual({ G9_1: "Riverbank" });
	});

	it("returns null when there is nothing to migrate", () => {
		expect(migrateFromLocalStorage(() => null, ["other-key"])).toBeNull();
	});
});

describe("normalizeData", () => {
	it("fills in missing fields of an older or partial file", () => {
		const d = normalizeData({ settings: { autodetect: false, hotkeys: { hide: "F8" } } });
		expect(d.settings.autodetect).toBe(false);
		expect(d.settings.hotkeys).toEqual({ clickThrough: "CommandOrControl+Shift+X", hide: "F8" });
		expect(d.runs).toEqual({});
	});
});

describe("guide navigation never dead-ends", () => {
	const lastAct4 = guide.find((a) => a.id === "act4")!.zones.length - 1;

	it("moves from the end of an act into the next one, even an empty act", () => {
		expect(nextPos(guide, { actId: "act4", zoneIndex: lastAct4 })).toEqual({ actId: "act5", zoneIndex: 0 });
		expect(nextPos(guide, { actId: "act5", zoneIndex: 0 })).toEqual({ actId: "act6", zoneIndex: 0 });
		expect(prevPos(guide, { actId: "act5", zoneIndex: 0 })).toEqual({ actId: "act4", zoneIndex: lastAct4 });
	});

	it("stops only at the very start and end of the guide", () => {
		expect(prevPos(guide, { actId: "act1", zoneIndex: 0 })).toBeNull();
		const last = guide[guide.length - 1];
		expect(nextPos(guide, { actId: last.id, zoneIndex: Math.max(0, last.zones.length - 1) })).toBeNull();
	});

	it("catches up every task before a position", () => {
		const pos = { actId: "act2" as const, zoneIndex: 1 };
		expect(canCatchUp(guide, pos, {})).toBe(true);
		const done = catchUpTo(guide, pos, {});
		expect(canCatchUp(guide, pos, done)).toBe(false);
		expect(findFirstUncompleted(guide, done)).toEqual(pos.zoneIndex === 1 && guide[1].zones[1].tasks.length ? pos : expect.anything());
	});
});

describe("levels", () => {
	it("parses target ranges", () => {
		expect(parseLevelRange("33")).toEqual([33, 33]);
		expect(parseLevelRange("54-55")).toEqual([54, 55]);
		expect(parseLevelRange("5–6")).toEqual([5, 6]);
		expect(parseLevelRange(undefined)).toBeNull();
	});

	it("compares against the zone target", () => {
		expect(compareToTarget(33, "33-34")).toBe("ok");
		expect(compareToTarget(32, "33-34")).toBe("under");
		expect(compareToTarget(29, "33-34")).toBe("far-under");
		expect(compareToTarget(40, "33-34")).toBe("over");
		expect(compareToTarget(10, undefined)).toBeNull();
	});

	it("compares against the area level", () => {
		expect(compareToArea(20, 20)).toBe("ok");
		expect(compareToArea(30, 20)).toBe("over");
		expect(compareToArea(15, 20)).toBe("far-under");
	});
});

describe("hotkeys", () => {
	const key = (k: string, code: string, mods: Partial<Record<"ctrlKey" | "shiftKey" | "altKey" | "metaKey", boolean>> = {}) => ({
		key: k,
		code,
		ctrlKey: false,
		shiftKey: false,
		altKey: false,
		metaKey: false,
		...mods,
	});

	it("builds accelerators", () => {
		expect(acceleratorFromEvent(key("x", "KeyX", { ctrlKey: true, shiftKey: true }))).toBe("CommandOrControl+Shift+X");
		expect(acceleratorFromEvent(key("F8", "F8"))).toBe("F8");
		expect(acceleratorFromEvent(key("1", "Digit1", { altKey: true }))).toBe("Alt+1");
	});

	it("rejects lone modifiers and unmodified letters", () => {
		expect(acceleratorFromEvent(key("Control", "ControlLeft", { ctrlKey: true }))).toBeNull();
		expect(acceleratorFromEvent(key("x", "KeyX"))).toBeNull();
	});

	it("displays Ctrl instead of CommandOrControl", () => {
		expect(displayAccelerator("CommandOrControl+Shift+H")).toBe("Ctrl+Shift+H");
	});
});

describe("classes and profiles", () => {
	it("maps ascendancies to base classes", () => {
		expect(baseClassOf("Invoker")).toBe("Monk");
		expect(baseClassOf("monk")).toBe("Monk");
		expect(baseClassOf("Some 1.0 Ascendancy")).toBeNull();
	});

	it("picks a class profile when one exists, otherwise the base route", () => {
		expect(profileForClass("Acolyte of Chayula")).toBe("monk");
		expect(profileForClass("Duelist")).toBe("standard");
		expect(profileForClass(undefined)).toBe("standard");
	});
});

describe("formatDuration", () => {
	it("formats minutes and hours", () => {
		expect(formatDuration(65_000)).toBe("1:05");
		expect(formatDuration(3_725_000)).toBe("1:02:05");
	});
});
