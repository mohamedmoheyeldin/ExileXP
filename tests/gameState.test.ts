import { describe, expect, it } from "vitest";
import { applyLine, initialGameState, type GameState } from "../electron/gameState.js";
import { parseLine } from "../electron/logParser.js";

const P = "2026/12/11 20:00:00 1 abcd [INFO Client 1] ";

function run(lines: string[]): GameState {
	let s = initialGameState();
	lines.forEach((l, i) => (s = applyLine(s, parseLine(P + l), 1000 * (i + 1))));
	return s;
}

describe("game state", () => {
	it("combines the area load with the scene name that follows", () => {
		const s = run(['Generating level 45 area "G5_1" with seed 1', "[SCENE] Set Source [Some New Zone]", ": You have entered Some New Zone."]);
		expect(s.area).toEqual({ id: "G5_1", level: 45, name: "Some New Zone", mappedName: null, since: 1000, awaitingName: false });
		expect(s.running).toBe(true);
	});

	it("keeps the guide zone of a side area", () => {
		const s = run(['Generating level 3 area "G1_3" with seed 1', "[SCENE] Set Source [Mud Burrow]"]);
		expect(s.area).toMatchObject({ id: "G1_3", name: "Mud Burrow", mappedName: "Clearfell" });
	});

	it("starts a new area on a scene change without a load line", () => {
		const s = run(['Generating level 1 area "G1_1" with seed 1', "[SCENE] Set Source [Riverbank]", "[SCENE] Set Source [Clearfell]"]);
		expect(s.area).toMatchObject({ id: null, level: null, name: "Clearfell", since: 3000 });
	});

	it("clears the area at character select and when the game closes", () => {
		expect(run(["[SCENE] Set Source [Riverbank]", "[SCENE] Set Source [(null)]"]).area).toBeNull();
		const closed = run(["[SCENE] Set Source [Riverbank]", "Closing game gracefully"]);
		expect(closed.area).toBeNull();
		expect(closed.running).toBe(false);
	});

	it("tracks the character and counts only its deaths", () => {
		const s = run([": Mira (Monk) is now level 3", ": Mira has been slain.", ": Other has been slain.", ": Mira (Monk) is now level 4"]);
		expect(s.character).toEqual({ name: "Mira", className: "Monk", level: 4 });
		expect(s.deaths).toBe(1);
	});

	it("returns the same object for lines that change nothing", () => {
		const s = initialGameState();
		expect(applyLine(s, parseLine(P + "Tile hash: 1"), 1)).toBe(s);
	});
});
