// Shapes the main process sends to the renderer (see electron/*.ts). Kept
// in step by hand: the renderer can't import from electron/.

export type CharacterInfo = { name: string; className: string; level: number };

export type AreaInfo = {
	id: string | null;
	level: number | null;
	name: string | null;
	mappedName: string | null; // guide zone for the area ID (side areas → parent zone)
	since: number;
	awaitingName: boolean;
};

export type GameState = {
	version: string | null;
	running: boolean | null;
	area: AreaInfo | null;
	character: CharacterInfo | null;
	deaths: number;
};

export type GameConfig = {
	path: string;
	language: string | null;
	resolution: string | null;
	windowMode: "fullscreen" | "borderless" | "windowed" | null;
};

export type Detected = {
	install: { gameDir: string; source: "steam" | "epic" | "standalone"; logPath: string | null } | null;
	logPath: string | null;
	manual: boolean;
	gameDir: string | null;
	config: GameConfig | null;
	knownAreaIds: number;
};

export type HotkeyStatus = Record<"clickThrough" | "hide", { accelerator: string; ok: boolean; error?: string }>;

export type UpdateStatus =
	| { state: "none" }
	| { state: "available"; version: string; url: string; canInstall: false }
	| { state: "downloading"; version: string }
	| { state: "ready"; version: string; canInstall: true }
	| { state: "error"; message: string };
