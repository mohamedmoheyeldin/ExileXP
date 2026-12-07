import type { ActId, ProfileId } from "../types/guide";

// Everything the overlay saves, as one versioned object. The main process
// writes it to %APPDATA%\ExileXP\exilexp-data.json (see electron/store.ts),
// so progress survives a cache clear and is easy to back up.
//
// Version history:
//   1 — first file-based version; migrated from the old localStorage keys.

export const DATA_VERSION = 1;

export type Hotkeys = { clickThrough: string; hide: string };

export const DEFAULT_HOTKEYS: Hotkeys = {
	clickThrough: "CommandOrControl+Shift+X",
	hide: "CommandOrControl+Shift+H",
};

export type Settings = {
	autodetect: boolean;
	autocompleteOnLeave: boolean;
	focusTracking: boolean;
	logDebug: boolean;
	// "Collect game data" for the 1.0 data job. Null = not chosen yet, which
	// means on in dev builds and off in releases.
	collectData: boolean | null;
	// Switch to (and create) the character the log says you're playing.
	followCharacter: boolean;
	// Move the overlay to the monitor the game is on.
	followGameMonitor: boolean;
	clientLogPath: string;
	hotkeys: Hotkeys;
	activeAct: ActId;
};

export type CharacterRecord = {
	profile: ProfileId;
	className?: string; // class or ascendancy from the log
	level?: number;
	createdAt: number;
	fromLog?: boolean; // created automatically from Client.txt
};

// Progress for one (profile, character) pair. Task IDs differ between
// profiles, so a re-classed character keeps each profile's ticks apart.
export type Slot = { completed: Record<string, boolean>; zoneByAct: Record<string, number> };

export type RunStats = {
	startedAt: number;
	elapsedMs: number; // in-game time (time spent in areas), excluding the current area
	actStarts: Partial<Record<ActId, number>>; // elapsedMs when the act was first entered
	deaths: Partial<Record<ActId, number>>;
};

export type AppData = {
	version: number;
	settings: Settings;
	characters: Record<string, CharacterRecord>;
	activeCharacter: string;
	slots: Record<string, Slot>; // key: slotKey(profile, character)
	learnedZones: Record<string, string>; // area ID → zone name the user taught
	zoneNotes: Record<string, string>; // normalized zone name → personal note
	runs: Record<string, RunStats>; // per character
	bestActStarts: Partial<Record<ActId, number>>; // personal bests across runs
	patchWarningDismissed: string;
};

export const DEFAULT_CHARACTER = "Default";

export function slotKey(profile: ProfileId, character: string): string {
	return `${profile}:${character}`;
}

export function defaultData(): AppData {
	return {
		version: DATA_VERSION,
		settings: {
			autodetect: true,
			autocompleteOnLeave: true,
			focusTracking: true,
			logDebug: false,
			collectData: null,
			followCharacter: true,
			followGameMonitor: true,
			clientLogPath: "",
			hotkeys: { ...DEFAULT_HOTKEYS },
			activeAct: "act1",
		},
		characters: {},
		activeCharacter: DEFAULT_CHARACTER,
		slots: {},
		learnedZones: {},
		zoneNotes: {},
		runs: {},
		bestActStarts: {},
		patchWarningDismissed: "",
	};
}

function parse<T>(raw: string | null, fallback: T): T {
	if (!raw) return fallback;
	try {
		return JSON.parse(raw) as T;
	} catch {
		return fallback;
	}
}

// Builds AppData from the localStorage keys used before v1. `get` reads a
// key, `keys` lists every key present.
export function migrateFromLocalStorage(get: (key: string) => string | null, keys: string[]): AppData | null {
	if (!keys.some((k) => k.startsWith("poe2-overlay-"))) return null;
	const d = defaultData();
	const onOff = (key: string, fallback: boolean) => {
		const v = get(key);
		return v === "on" ? true : v === "off" ? false : fallback;
	};
	d.settings.autodetect = onOff("poe2-overlay-autodetect", true);
	d.settings.autocompleteOnLeave = onOff("poe2-overlay-autocomplete-on-leave", true);
	d.settings.focusTracking = onOff("poe2-overlay-focus-track", true);
	d.settings.logDebug = onOff("poe2-overlay-log-debug", false);
	d.settings.clientLogPath = get("poe2-overlay-client-log-path") ?? "";
	const act = get("poe2-overlay-active-act");
	if (act) d.settings.activeAct = act as ActId;

	const oldChars = parse<Record<string, { class: ProfileId; createdAt: number }>>(get("poe2-overlay-characters"), {});
	for (const [name, rec] of Object.entries(oldChars)) {
		d.characters[name] = { profile: rec.class, createdAt: rec.createdAt };
	}
	d.activeCharacter = get("poe2-overlay-active-character") ?? Object.keys(d.characters)[0] ?? DEFAULT_CHARACTER;
	if (!d.characters[d.activeCharacter]) {
		const p = get("poe2-overlay-profile");
		d.characters[d.activeCharacter] = { profile: p === "monk" ? "monk" : "standard", createdAt: Date.now() };
	}

	for (const key of keys) {
		const pm = key.match(/^poe2-overlay-progress:([^:]+):(.+)$/);
		if (pm) {
			const k = slotKey(pm[1] as ProfileId, pm[2]);
			d.slots[k] = { zoneByAct: d.slots[k]?.zoneByAct ?? {}, completed: parse(get(key), {}) };
		}
		const zm = key.match(/^poe2-overlay-active-zone-by-act:([^:]+):(.+)$/);
		if (zm) {
			const k = slotKey(zm[1] as ProfileId, zm[2]);
			d.slots[k] = { completed: d.slots[k]?.completed ?? {}, zoneByAct: parse(get(key), {}) };
		}
	}
	d.learnedZones = parse(get("poe2-overlay-learned-zone-ids"), {});
	d.patchWarningDismissed = get("poe2-overlay-patch-warning-dismissed") ?? "";
	return d;
}

// Fills in anything a saved file is missing (older or hand-edited files),
// so the rest of the app can rely on every field.
export function normalizeData(raw: unknown): AppData {
	const d = defaultData();
	if (!raw || typeof raw !== "object") return d;
	const r = raw as Partial<AppData>;
	return {
		...d,
		...r,
		version: DATA_VERSION,
		settings: { ...d.settings, ...r.settings, hotkeys: { ...d.settings.hotkeys, ...r.settings?.hotkeys } },
		characters: r.characters ?? {},
		slots: r.slots ?? {},
		learnedZones: r.learnedZones ?? {},
		zoneNotes: r.zoneNotes ?? {},
		runs: r.runs ?? {},
		bestActStarts: r.bestActStarts ?? {},
	};
}
