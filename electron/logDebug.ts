import fs from "node:fs";
import path from "node:path";
import { stripAddresses } from "./logSanitize.js";

// Log-debug mode: appends every Client.txt line the tail didn't recognise to
// <dir>/unmatched-YYYY-MM-DD.log, so new 1.0 zones and log format changes
// are easy to collect. Off by default; toggled from Settings. Addresses are
// stripped before anything is written.

function localDate(d = new Date()): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function createLogDebugWriter(dir: string) {
	let enabled = false;
	let stream: fs.WriteStream | null = null;
	let streamDate = "";

	function close() {
		stream?.end();
		stream = null;
		streamDate = "";
	}

	function getStream(): fs.WriteStream {
		const today = localDate();
		if (!stream || streamDate !== today) {
			close();
			fs.mkdirSync(dir, { recursive: true });
			stream = fs.createWriteStream(path.join(dir, `unmatched-${today}.log`), { flags: "a" });
			stream.on("error", (e) => {
				console.warn("[logDebug] write failed:", e);
				close();
			});
			streamDate = today;
		}
		return stream;
	}

	return {
		dir,
		isEnabled: () => enabled,
		setEnabled(value: boolean) {
			enabled = value;
			if (!enabled) close();
			console.log("[logDebug]", enabled ? `on → ${dir}` : "off");
		},
		write(line: string) {
			if (!enabled) return;
			const clean = stripAddresses(line.replace(/\r$/, ""));
			if (!clean.trim()) return;
			getStream().write(clean + "\n");
		},
		dispose: close,
	};
}
