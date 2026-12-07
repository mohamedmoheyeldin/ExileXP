import fs from "node:fs";
import path from "node:path";

// The overlay's saved data (progress, characters, settings) as one JSON
// file in the user's app-data folder. The renderer owns the format (see
// src/state/appData.ts); main only reads and writes it, and reads the
// hotkeys out of it at startup.

export function createDataStore(dir: string) {
	const file = path.join(dir, "exilexp-data.json");

	function read(): string | null {
		try {
			return fs.readFileSync(file, "utf8");
		} catch {
			return null;
		}
	}

	function write(json: string) {
		try {
			JSON.parse(json); // never replace a good file with a broken one
			fs.mkdirSync(dir, { recursive: true });
			const tmp = `${file}.tmp`;
			fs.writeFileSync(tmp, json, "utf8");
			// Keep the previous version as a backup.
			if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak`);
			fs.renameSync(tmp, file);
		} catch (e) {
			console.warn("[store] save failed:", e);
		}
	}

	function readHotkeys(): { clickThrough?: string; hide?: string } {
		try {
			const raw = read();
			return raw ? ((JSON.parse(raw) as { settings?: { hotkeys?: object } }).settings?.hotkeys ?? {}) : {};
		} catch {
			return {};
		}
	}

	return { file, read, write, readHotkeys };
}
