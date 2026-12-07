import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	findCatchUp,
	findLastArea,
	findLastCharacter,
	findLastGameVersion,
	INTERNAL_TO_DISPLAY,
	lineTime,
	parseLine,
} from "../electron/logParser.js";
import { guide } from "../src/data/acts/index.js";

// Synthetic log in the real 0.5 format (no real addresses; see
// docs/ROADMAP.md "Game log reference"). Never put a raw Client.txt here.
const fixture = readFileSync(new URL("./fixtures/client-0.5-session.txt", import.meta.url), "utf8").split(/\r?\n/);

const PREFIX = "2026/12/05 14:29:04 23320562 2caa22f9 [DEBUG Client 25088] ";

describe("parseLine", () => {
	it("reads the game version", () => {
		expect(parseLine(`${PREFIX}[HTTP2] User agent: PoE poe2_production/tags/0.5.5h Windows x64`)).toEqual({
			kind: "version",
			version: "0.5.5h",
		});
	});

	it("reads a named scene", () => {
		expect(parseLine(`${PREFIX}[SCENE] Set Source [Bloodreaver Manor Hideout]`)).toEqual({
			kind: "scene",
			name: "Bloodreaver Manor Hideout",
		});
	});

	it.each(["(null)", "(unknown)"])("treats scene %s as cleared", (marker) => {
		expect(parseLine(`${PREFIX}[SCENE] Set Source [${marker}]`)).toEqual({ kind: "scene-cleared", marker });
	});

	it("reads 'You have entered', with trailing junk", () => {
		expect(parseLine(`${PREFIX}: You have entered The Grelwood.  \r`)).toEqual({
			kind: "zone",
			name: "The Grelwood",
		});
	});

	it("maps a known internal area ID", () => {
		expect(parseLine(`${PREFIX}Generating level 1 area "G1_1" with seed 4130027614`)).toEqual({
			kind: "internal",
			id: "G1_1",
			level: 1,
			mapped: "Riverbank",
		});
	});

	it("keeps an unknown internal area ID unmapped", () => {
		expect(parseLine(`${PREFIX}Generating level 65 area "HideoutVampireManor" with seed 1`)).toEqual({
			kind: "internal",
			id: "HideoutVampireManor",
			level: 65,
			mapped: null,
		});
	});

	it("returns other lines as unmatched, and empty ones as blank", () => {
		const line = `${PREFIX}Tile hash: 12345`;
		expect(parseLine(line)).toEqual({ kind: "unmatched", line });
		expect(parseLine("   ")).toEqual({ kind: "blank" });
	});
});

const INFO = "2026/12/11 20:01:02 23320562 2caa22f9 [INFO Client 25088] ";

describe("parseLine: character, session and speech lines", () => {
	it("reads a level-up with class or ascendancy", () => {
		expect(parseLine(`${INFO}: Mira (Monk) is now level 7`)).toEqual({
			kind: "level-up",
			name: "Mira",
			className: "Monk",
			level: 7,
		});
		expect(parseLine(`${INFO}: Mira (Acolyte of Chayula) is now level 41`)).toMatchObject({
			className: "Acolyte of Chayula",
			level: 41,
		});
	});

	it("reads a death", () => {
		expect(parseLine(`${INFO}: Mira has been slain.`)).toEqual({ kind: "death", name: "Mira" });
	});

	it("reads game start, close and focus", () => {
		expect(parseLine("2026/12/05 14:27:45 ***** LOG FILE OPENING *****")).toEqual({ kind: "game-open" });
		expect(parseLine(`${INFO}Closing game gracefully`)).toEqual({ kind: "game-close" });
		expect(parseLine(`${INFO}[WINDOW] Gained focus`)).toEqual({ kind: "focus", gained: true });
		expect(parseLine(`${INFO}[WINDOW] Lost focus`)).toEqual({ kind: "focus", gained: false });
	});

	it("reads NPC speech", () => {
		expect(parseLine(`${INFO}Doryani: As expected.`)).toEqual({ kind: "npc", speaker: "Doryani", text: "As expected." });
		expect(parseLine(`${INFO}The Hooded One: Wake up, exile.`)).toMatchObject({ speaker: "The Hooded One" });
	});

	it("drops player chat and keeps system lines out of NPC speech", () => {
		for (const msg of ["#Someone: hello", "$Trader: wts ring", "%Party: go", "&Guild: hi", "@From Someone: hi"]) {
			expect(parseLine(INFO + msg)).toEqual({ kind: "chat" });
		}
		expect(parseLine(`${INFO}Enumerated adapter: Microsoft Basic Render Driver`).kind).toBe("unmatched");
	});
});

describe("lineTime", () => {
	it("reads the local timestamp", () => {
		expect(lineTime(INFO)).toBe(new Date(2026, 11, 11, 20, 1, 2).getTime());
		expect(lineTime("no time")).toBeNull();
	});
});

describe("findLastCharacter and findLastArea", () => {
	it("return the most recent entries", () => {
		const lines = [
			`${INFO}: Mira (Monk) is now level 7`,
			`${PREFIX}Generating level 8 area "G1_4" with seed 1`,
			`${INFO}: Mira (Monk) is now level 8`,
			`${PREFIX}Generating level 10 area "G1_5" with seed 1`,
		];
		expect(findLastCharacter(lines)).toEqual({ name: "Mira", className: "Monk", level: 8 });
		expect(findLastArea(lines)).toEqual({ id: "G1_5", level: 10 });
		expect(findLastCharacter([])).toBeNull();
		expect(findLastArea([])).toBeNull();
	});
});

describe("a 0.5 session log", () => {
	const parsed = fixture.map(parseLine);
	const kinds = (k: string) => parsed.filter((p) => p.kind === k);

	it("finds the zones in order", () => {
		const scenes = parsed.flatMap((p) => (p.kind === "scene" ? [p.name] : []));
		expect(scenes).toEqual(["Riverbank", "Clearfell Encampment", "Bloodreaver Manor Hideout"]);
	});

	it("finds every internal area ID", () => {
		expect(kinds("internal")).toEqual([
			{ kind: "internal", id: "G1_1", level: 1, mapped: "Riverbank" },
			{ kind: "internal", id: "G1_town", level: 15, mapped: "Clearfell Encampment" },
			{ kind: "internal", id: "HideoutVampireManor", level: 65, mapped: null },
		]);
	});

	it("reads NPC speech, focus and session lines", () => {
		expect(kinds("npc")).toEqual([{ kind: "npc", speaker: "Renly", text: "Welcome to the encampment." }]);
		expect(kinds("focus")).toEqual([
			{ kind: "focus", gained: true },
			{ kind: "focus", gained: false },
		]);
		expect(kinds("game-open")).toHaveLength(1);
		expect(kinds("game-close")).toHaveLength(1);
	});
});

describe("findCatchUp", () => {
	it("stays hidden when the last scene is blank, even with older zones", () => {
		expect(findCatchUp(fixture)).toEqual({ kind: "scene-cleared", marker: "(unknown)" });
	});

	it("returns the most recent named scene", () => {
		const upToHideout = fixture.slice(0, fixture.findIndex((l) => l.includes("[(unknown)]")));
		expect(findCatchUp(upToHideout)).toEqual({ kind: "scene", name: "Bloodreaver Manor Hideout" });
	});

	it("falls back to 'You have entered' when it is the most recent signal", () => {
		expect(findCatchUp([`${PREFIX}[SCENE] Set Source [Riverbank]`, `${PREFIX}: You have entered Clearfell.`])).toEqual({
			kind: "zone",
			name: "Clearfell",
		});
	});

	it("uses the most recent internal ID only when there is no scene or zone line", () => {
		expect(
			findCatchUp([
				`${PREFIX}Generating level 1 area "G1_1" with seed 1`,
				`${PREFIX}Generating level 3 area "G1_2" with seed 1`,
				`${PREFIX}Doryani: Quickly.`,
			]),
		).toEqual({ kind: "internal", id: "G1_2", level: 3, mapped: "Clearfell" });
	});

	it("returns null when nothing is found", () => {
		expect(findCatchUp([`${PREFIX}Doryani: Quickly.`, ""])).toBeNull();
	});
});

describe("findLastGameVersion", () => {
	it("returns the latest version when the log spans an update", () => {
		const lines = [
			...fixture,
			`2026/12/11 20:00:00 1 2 [INFO Client 1] [HTTP2] User agent: PoE poe2_production/tags/1.0.0 Windows x64`,
		];
		expect(findLastGameVersion(lines)).toBe("1.0.0");
		expect(findLastGameVersion(fixture)).toBe("0.5.5h");
		expect(findLastGameVersion([])).toBeNull();
	});
});

describe("INTERNAL_TO_DISPLAY", () => {
	// Autodetect looks zones up by display name, so every mapped name has to
	// match a zone.name in src/data/acts letter for letter.
	it("only maps to zone names that exist in the guide", () => {
		const zoneNames = new Set(guide.flatMap((act) => act.zones.map((z) => z.name)));
		const missing = Object.entries(INTERNAL_TO_DISPLAY).filter(([, name]) => !zoneNames.has(name));
		expect(missing).toEqual([]);
	});
});
