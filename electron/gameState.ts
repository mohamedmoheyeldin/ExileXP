import type { CharacterInfo, ParsedLine } from "./logParser.js";

// What the log says about the game right now. Main keeps it up to date
// from the tail and sends it to the renderer on every change; the renderer
// can also ask for it at any time, so nothing sent before the window was
// listening is lost.

export type AreaInfo = {
	id: string | null; // internal area ID, if the "Generating level" line was seen
	level: number | null; // area level
	name: string | null; // display name from [SCENE]
	// Guide zone the area ID maps to (INTERNAL_TO_DISPLAY). Side areas map
	// to their parent zone, so this can differ from `name`.
	mappedName: string | null;
	since: number; // ms timestamp the area was entered
	awaitingName: boolean; // loaded, [SCENE] name not seen yet
};

export type GameState = {
	version: string | null;
	running: boolean | null; // null = unknown (no session line seen yet)
	area: AreaInfo | null; // null at character select / loading
	character: CharacterInfo | null;
	deaths: number; // deaths seen since the overlay started (live only)
};

export function initialGameState(): GameState {
	return { version: null, running: null, area: null, character: null, deaths: 0 };
}

// Applies one live parsed line. Returns the same object when nothing
// changed. `now` is when the line was read.
export function applyLine(s: GameState, p: ParsedLine, now: number): GameState {
	switch (p.kind) {
		case "version":
			return p.version === s.version ? s : { ...s, version: p.version };
		case "game-open":
			return { ...s, running: true, area: null };
		case "game-close":
			return { ...s, running: false, area: null };
		case "internal":
			// The area loads first; its display name follows on the [SCENE] line.
			return { ...s, running: true, area: { id: p.id, level: p.level, name: p.mapped, mappedName: p.mapped, since: now, awaitingName: true } };
		case "scene":
		case "zone":
			// The display name of the area that just loaded.
			if (s.area?.awaitingName) return { ...s, running: true, area: { ...s.area, name: p.name, awaitingName: false } };
			// Repeat of the current zone ("You have entered" after [SCENE]).
			if (s.area?.name === p.name) return s;
			// A zone change seen only by name.
			return { ...s, running: true, area: { id: null, level: null, name: p.name, mappedName: null, since: now, awaitingName: false } };
		case "scene-cleared":
			return s.area === null ? s : { ...s, area: null };
		case "level-up":
			return { ...s, character: { name: p.name, className: p.className, level: p.level } };
		case "death":
			if (s.character && p.name !== s.character.name) return s;
			return { ...s, deaths: s.deaths + 1 };
		default:
			return s;
	}
}
