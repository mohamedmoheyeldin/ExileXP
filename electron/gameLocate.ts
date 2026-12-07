import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Finds the Path of Exile 2 install, its Client.txt and the game's config
// file. Order: every Steam library (libraryfolders.vdf), Epic Games
// manifests, then the standalone client's usual folders on each drive.

export type GameSource = "steam" | "epic" | "standalone";

export type GameInstall = {
	gameDir: string;
	source: GameSource;
	logPath: string | null;
};

const GAME_FOLDER = "Path of Exile 2";
const STEAM_APP_ID = "2694490";

// ── Pure parsers (tested) ──────────────────────────────────────────────────

// Library folders from Steam's steamapps/libraryfolders.vdf. Libraries that
// list the PoE2 app ID come first.
export function parseLibraryFolders(vdf: string): string[] {
	const withGame: string[] = [];
	const others: string[] = [];
	// Each library is a block: "0" { "path" "C:\\..." ... "apps" { "2694490" "..." } }
	const blocks = vdf.split(/\n\s*"\d+"\s*\n\s*\{/).slice(1);
	for (const block of blocks) {
		const m = block.match(/"path"\s+"([^"]+)"/);
		if (!m) continue;
		const dir = m[1].replace(/\\\\/g, "\\");
		(new RegExp(`"${STEAM_APP_ID}"`).test(block) ? withGame : others).push(dir);
	}
	return [...withGame, ...others];
}

// Install folder from an Epic Games launcher manifest (*.item, JSON), or
// null if the manifest isn't for PoE2.
export function parseEpicManifest(json: string): string | null {
	try {
		const m = JSON.parse(json) as { DisplayName?: string; InstallLocation?: string };
		if (m.InstallLocation && /path of exile 2/i.test(m.DisplayName ?? "")) return m.InstallLocation;
	} catch {
		/* not JSON */
	}
	return null;
}

// Picks the log to tail: the most recently written of Client.txt and
// LatestClient.txt.
export function pickClientLog(candidates: { path: string; mtimeMs: number }[]): string | null {
	if (candidates.length === 0) return null;
	return [...candidates].sort((a, b) => b.mtimeMs - a.mtimeMs)[0].path;
}

export type GameConfig = {
	language: string | null;
	resolution: string | null;
	windowMode: "fullscreen" | "borderless" | "windowed" | null;
};

// Language and display settings from poe2_production_Config.ini.
export function parseGameConfig(ini: string): GameConfig {
	const get = (key: string) => ini.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1].trim() ?? null;
	const w = get("resolution_width");
	const h = get("resolution_height");
	const fullscreen = get("fullscreen");
	const borderless = get("borderless_windowed_fullscreen");
	return {
		language: get("language"),
		resolution: w && h ? `${w}×${h}` : null,
		windowMode:
			fullscreen === "true" ? "fullscreen" : borderless === "true" ? "borderless" : fullscreen === "false" ? "windowed" : null,
	};
}

// ── File-system lookups ────────────────────────────────────────────────────

function exists(p: string): boolean {
	try {
		return fs.existsSync(p);
	} catch {
		return false;
	}
}

// Client.txt for a game folder, or null.
export function findClientLog(gameDir: string): string | null {
	const candidates: { path: string; mtimeMs: number }[] = [];
	for (const name of ["Client.txt", "LatestClient.txt"]) {
		const p = path.join(gameDir, "logs", name);
		try {
			candidates.push({ path: p, mtimeMs: fs.statSync(p).mtimeMs });
		} catch {
			/* missing */
		}
	}
	return pickClientLog(candidates);
}

function steamRoots(): string[] {
	const roots: string[] = [];
	try {
		const out = execFileSync("reg", ["query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"], {
			encoding: "utf8",
			windowsHide: true,
			timeout: 3000,
		});
		const m = out.match(/SteamPath\s+REG_SZ\s+(.+)/);
		if (m) roots.push(m[1].trim());
	} catch {
		/* no Steam, or not Windows */
	}
	roots.push("C:/Program Files (x86)/Steam", "C:/Program Files/Steam");
	return [...new Set(roots.map((r) => path.normalize(r)))];
}

function steamCandidates(): string[] {
	const dirs: string[] = [];
	for (const root of steamRoots()) {
		const vdf = path.join(root, "steamapps", "libraryfolders.vdf");
		let libs = [root];
		try {
			libs = [...parseLibraryFolders(fs.readFileSync(vdf, "utf8")), root];
		} catch {
			/* no vdf */
		}
		for (const lib of libs) dirs.push(path.join(lib, "steamapps", "common", GAME_FOLDER));
	}
	return dirs;
}

function epicCandidates(): string[] {
	const dir = path.join(process.env.ProgramData ?? "C:/ProgramData", "Epic", "EpicGamesLauncher", "Data", "Manifests");
	const out: string[] = [];
	try {
		for (const f of fs.readdirSync(dir)) {
			if (!f.endsWith(".item")) continue;
			const loc = parseEpicManifest(fs.readFileSync(path.join(dir, f), "utf8"));
			if (loc) out.push(loc);
		}
	} catch {
		/* no Epic */
	}
	return out;
}

const DRIVES = ["C", "D", "E", "F", "G", "H"];
const STANDALONE_PATTERNS = [
	"Program Files (x86)/Grinding Gear Games/Path of Exile 2",
	"Program Files/Grinding Gear Games/Path of Exile 2",
	"Grinding Gear Games/Path of Exile 2",
	"Games/Path of Exile 2",
	// Steam libraries that libraryfolders.vdf didn't list (old installs).
	"SteamLibrary/steamapps/common/Path of Exile 2",
	"Steam/steamapps/common/Path of Exile 2",
	"Games/Steam/steamapps/common/Path of Exile 2",
];

function standaloneCandidates(): string[] {
	return DRIVES.flatMap((d) => STANDALONE_PATTERNS.map((p) => `${d}:/${p}`));
}

// First install found with a Client.txt; failing that, the first install
// folder found at all (the game may not have written a log yet).
export function detectGameInstall(): GameInstall | null {
	const groups: [GameSource, string[]][] = [
		["steam", steamCandidates()],
		["epic", epicCandidates()],
		["standalone", standaloneCandidates()],
	];
	let firstDir: GameInstall | null = null;
	for (const [source, dirs] of groups) {
		for (const gameDir of dirs) {
			if (!exists(gameDir)) continue;
			const logPath = findClientLog(gameDir);
			if (logPath) return { gameDir: path.normalize(gameDir), source, logPath };
			firstDir ??= { gameDir: path.normalize(gameDir), source, logPath: null };
		}
	}
	return firstDir;
}

// Game folder for a Client.txt path the user picked (…/logs/Client.txt).
export function gameDirFromLog(logPath: string): string {
	return path.dirname(path.dirname(logPath));
}

export function readGameConfig(documentsDir: string): (GameConfig & { path: string }) | null {
	const p = path.join(documentsDir, "My Games", GAME_FOLDER, "poe2_production_Config.ini");
	try {
		return { ...parseGameConfig(fs.readFileSync(p, "utf8")), path: p };
	} catch {
		return null;
	}
}
