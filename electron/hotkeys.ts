import { globalShortcut } from "electron";

// Global hotkeys, configurable in Settings. Registration fails silently in
// Electron when another app owns the shortcut, so each result is reported
// back to the renderer to show.

export type HotkeyAction = "clickThrough" | "hide";
export type HotkeyMap = Record<HotkeyAction, string>;
export type HotkeyStatus = Record<HotkeyAction, { accelerator: string; ok: boolean; error?: string }>;

export const DEFAULT_HOTKEYS: HotkeyMap = {
	clickThrough: "CommandOrControl+Shift+X",
	hide: "CommandOrControl+Shift+H",
};

export function createHotkeys(handlers: Record<HotkeyAction, () => void>) {
	let status: HotkeyStatus | null = null;

	function apply(map: Partial<HotkeyMap>): HotkeyStatus {
		const next: HotkeyMap = { ...DEFAULT_HOTKEYS, ...map };
		if (status) {
			for (const s of Object.values(status)) if (s.ok) globalShortcut.unregister(s.accelerator);
		}
		const result = {} as HotkeyStatus;
		for (const action of Object.keys(next) as HotkeyAction[]) {
			const accelerator = next[action].trim();
			if (!accelerator) {
				result[action] = { accelerator, ok: false, error: "No shortcut set" };
				continue;
			}
			try {
				const ok = globalShortcut.register(accelerator, handlers[action]);
				result[action] = ok ? { accelerator, ok } : { accelerator, ok, error: "Another program is using this shortcut" };
			} catch (e) {
				result[action] = { accelerator, ok: false, error: e instanceof Error ? e.message : "Invalid shortcut" };
			}
			if (!result[action].ok) console.warn(`[hotkeys] ${action} = ${accelerator}: ${result[action].error}`);
		}
		status = result;
		return result;
	}

	return { apply, getStatus: () => status };
}
