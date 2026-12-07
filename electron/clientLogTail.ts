import fs from "node:fs";
import { BrowserWindow } from "electron";
import { findCatchUp, findLastGameVersion, parseLine, type ParsedLine } from "./logParser.js";

// Startup catch-up reads this much from the end of Client.txt to find the
// current zone.
const CATCH_UP_BYTES = 64 * 1024;
// How far back from the end of Client.txt to look for the version line at
// startup. The line is near the top of each game session.
const VERSION_SCAN_BYTES = 16 * 1024 * 1024;

// Reads the last `maxBytes` of the file as lines.
function readTailLines(p: string, size: number, maxBytes: number): string[] {
	const scanSize = Math.min(size, maxBytes);
	if (scanSize <= 0) return [];
	const fd = fs.openSync(p, "r");
	try {
		const buf = Buffer.alloc(scanSize);
		fs.readSync(fd, buf, 0, scanSize, size - scanSize);
		return buf.toString("utf8").split(/\r?\n/);
	} finally {
		fs.closeSync(fd);
	}
}

type TailHooks = {
	onSceneCleared?: (opts: { immediate: boolean }) => void;
	onZoneEntered?: () => void;
	// Live lines none of the patterns matched (log-debug mode).
	onUnmatchedLine?: (line: string) => void;
	// Game version from the most recent game start, or null if not found.
	onGameVersion?: (version: string | null) => void;
	// Every live line, parsed (game state, data collector).
	onLine?: (line: string, parsed: ParsedLine) => void;
	// The last part of the log read at startup (character, area).
	onHistory?: (lines: string[]) => void;
};

export function createClientLogTail(
	getPath: () => string | null,
	win: BrowserWindow,
	hooks: TailHooks = {},
) {
	let watching: { path: string; offset: number } | null = null;

	function stop() {
		if (watching) fs.unwatchFile(watching.path);
		watching = null;
	}

	function start() {
		const p = getPath();
		if (!p || !fs.existsSync(p)) {
			console.log("[clientLogTail] no path or file does not exist:", p);
			hooks.onGameVersion?.(null);
			return;
		}
		const stat = fs.statSync(p);
		console.log("[clientLogTail] watching", p, "size=" + stat.size);

		try {
			const history = readTailLines(p, stat.size, VERSION_SCAN_BYTES);
			const version = findLastGameVersion(history);
			console.log("[clientLogTail] game version =", version);
			hooks.onGameVersion?.(version);
			hooks.onHistory?.(history);
		} catch (e) {
			console.warn("[clientLogTail] version scan failed:", e);
		}

		function emit(line: string) {
			const parsed = parseLine(line);
			hooks.onLine?.(line, parsed);
			switch (parsed.kind) {
				case "version":
					console.log("[clientLogTail] game version =", parsed.version);
					hooks.onGameVersion?.(parsed.version);
					return;
				// SCENE — primary live signal. Fires on every zone transition
				// and also when the player is in a between-scenes state.
				case "scene-cleared":
					console.log("[clientLogTail] scene cleared =", parsed.marker);
					win.webContents.send("overlay:scene-cleared", parsed.marker);
					hooks.onSceneCleared?.({ immediate: false });
					return;
				case "scene":
					console.log("[clientLogTail] scene =", parsed.name);
					win.webContents.send("overlay:zone-entered", parsed.name);
					hooks.onZoneEntered?.();
					return;
				// "You have entered X." — fallback / catch-up signal.
				case "zone":
					console.log("[clientLogTail] zone entered (display) =", parsed.name);
					win.webContents.send("overlay:zone-entered", parsed.name);
					hooks.onZoneEntered?.();
					return;
				// "Generating level X area Y" — internal IDs, last resort.
				case "internal":
					if (parsed.mapped) {
						console.log("[clientLogTail] zone entered (internal) =", parsed.id, "→", parsed.mapped);
						win.webContents.send("overlay:zone-entered", parsed.mapped);
						hooks.onZoneEntered?.();
					} else {
						console.log("[clientLogTail] zone entered (unmapped internal) =", parsed.id);
						win.webContents.send("overlay:zone-internal", parsed.id);
					}
					return;
				case "unmatched":
					hooks.onUnmatchedLine?.(parsed.line);
					return;
				default:
					return;
			}
		}

		// Catch-up: find the most recent state signal near the end of the log.
		// If the most recent SCENE is "(null)" / "(unknown)" — the player is
		// at character select — the overlay stays hidden instead of falling
		// back to an older zone (see findCatchUp).
		try {
			const state = findCatchUp(readTailLines(p, stat.size, CATCH_UP_BYTES));
			if (state?.kind === "scene-cleared") {
				console.log("[clientLogTail] catch-up: most-recent SCENE is blank →", state.marker);
				win.webContents.send("overlay:scene-cleared", state.marker);
				// Immediate at startup: no grace window — the player is already
				// at character select, so don't flash the overlay first.
				hooks.onSceneCleared?.({ immediate: true });
			} else if (state?.kind === "scene" || state?.kind === "zone") {
				console.log("[clientLogTail] catch-up: emitting most-recent", state.kind, "=", state.name);
				win.webContents.send("overlay:zone-entered", state.name);
				hooks.onZoneEntered?.();
			} else if (state?.kind === "internal") {
				if (state.mapped) {
					console.log("[clientLogTail] catch-up: emitting internal-id zone =", state.id, "→", state.mapped);
					win.webContents.send("overlay:zone-entered", state.mapped);
					hooks.onZoneEntered?.();
				} else {
					console.log("[clientLogTail] catch-up: unmapped internal =", state.id);
					win.webContents.send("overlay:zone-internal", state.id);
				}
			}
		} catch (e) {
			console.warn("[clientLogTail] catch-up scan failed:", e);
		}

		watching = { path: p, offset: stat.size };
		fs.watchFile(p, { interval: 1000 }, (curr) => {
			if (!watching) return;
			if (curr.size < watching.offset) watching.offset = 0; // rotation
			const len = curr.size - watching.offset;
			if (len <= 0) return;
			const fd = fs.openSync(watching.path, "r");
			const buf = Buffer.alloc(len);
			fs.readSync(fd, buf, 0, len, watching.offset);
			fs.closeSync(fd);
			watching.offset = curr.size;
			for (const line of buf.toString("utf8").split(/\r?\n/)) emit(line);
		});
	}

	return {
		start,
		stop,
		restart() {
			stop();
			start();
		},
	};
}
