// Decides what the foreground window is, from one line of the focus
// watcher's PowerShell output: "<pid> <processName>" ("<pid> _" when the
// process couldn't be read), optionally followed by a tab and the window's
// rectangle in physical pixels: "<left> <top> <right> <bottom>". No
// Electron imports, so it can be tested.

// Process names (case-insensitive substring match) that count as the "game"
// for visibility purposes. Add to this list if PoE2 ships under a different
// binary name in future patches.
export const POE_NAMES = ["pathofexile2", "pathofexilesteam", "pathofexile"];

export type Rect = { x: number; y: number; width: number; height: number };
export type Foreground = { pid: number; name: string; rect?: Rect };

export function parseForegroundLine(line: string): Foreground | null {
	const [head, rectPart] = line.trim().split("	");
	const m = head.trim().match(/^(\d+)\s+(.+)$/);
	if (!m) return null;
	const fg: Foreground = { pid: Number(m[1]), name: m[2].trim() };
	const r = rectPart?.trim().match(/^(-?\d+) (-?\d+) (-?\d+) (-?\d+)$/);
	if (r) {
		const [left, top, right, bottom] = r.slice(1).map(Number);
		if (right > left && bottom > top) fg.rect = { x: left, y: top, width: right - left, height: bottom - top };
	}
	return fg;
}

// "self" is matched by process ID, never by name: any app whose process is
// called "electron" (VS Code-style apps, other overlays) is not ExileXP.
export function classifyForeground(fg: Foreground, selfPids: ReadonlySet<number>): "poe" | "self" | "other" {
	if (fg.pid > 0 && selfPids.has(fg.pid)) return "self";
	const name = fg.name.toLowerCase();
	if (POE_NAMES.some((n) => name.includes(n))) return "poe";
	return "other";
}
