// Turns a key press into an Electron accelerator ("CommandOrControl+Shift+X").
// Returns null for a lone modifier or a key Electron can't bind. A global
// shortcut needs at least one modifier, except the function keys.

type KeyLike = { key: string; code: string; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean };

const NAMED: Record<string, string> = {
	ArrowUp: "Up",
	ArrowDown: "Down",
	ArrowLeft: "Left",
	ArrowRight: "Right",
	" ": "Space",
	Enter: "Enter",
	Tab: "Tab",
	Backspace: "Backspace",
	Delete: "Delete",
	Insert: "Insert",
	Home: "Home",
	End: "End",
	PageUp: "PageUp",
	PageDown: "PageDown",
	Escape: "Escape",
};

function keyName(e: KeyLike): string | null {
	if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
	if (/^Digit\d$/.test(e.code)) return e.code.slice(5);
	if (/^Numpad\d$/.test(e.code)) return `num${e.code.slice(6)}`;
	if (/^F([1-9]|1\d|2[0-4])$/.test(e.key)) return e.key;
	return NAMED[e.key] ?? null;
}

export function acceleratorFromEvent(e: KeyLike): string | null {
	if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return null;
	const key = keyName(e);
	if (!key) return null;
	const mods: string[] = [];
	if (e.ctrlKey) mods.push("CommandOrControl");
	if (e.altKey) mods.push("Alt");
	if (e.shiftKey) mods.push("Shift");
	if (e.metaKey) mods.push("Super");
	if (mods.length === 0 && !/^F\d+$/.test(key)) return null;
	return [...mods, key].join("+");
}

// "CommandOrControl+Shift+X" → "Ctrl+Shift+X" for display.
export function displayAccelerator(acc: string): string {
	return acc.replace(/CommandOrControl|CmdOrCtrl/g, "Ctrl").replace(/Super/g, "Win");
}
