import { spawn, type ChildProcess } from "node:child_process";
import { BrowserWindow } from "electron";
import { classifyForeground, parseForegroundLine, type Rect } from "./focusMatch.js";

// Inline PowerShell that prints the foreground window's process ID, name and
// rectangle ("<pid> <name>	<l> <t> <r> <b>", physical pixels) once per tick
// on stdout. Lives as a long-running child
// so we don't pay the PowerShell-startup cost on every poll.
const PS_SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
public class WT {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@
[WT]::SetProcessDPIAware() | Out-Null
while ($true) {
    $procId = [uint32]0
    $h = [WT]::GetForegroundWindow()
    [WT]::GetWindowThreadProcessId($h, [ref]$procId) | Out-Null
    $r = New-Object RECT
    [WT]::GetWindowRect($h, [ref]$r) | Out-Null
    $rect = "$($r.Left) $($r.Top) $($r.Right) $($r.Bottom)"
    try {
        $p = Get-Process -Id $procId -ErrorAction Stop
        Write-Output "$procId $($p.ProcessName)\`t$rect"
    } catch {
        Write-Output "$procId _\`t$rect"
    }
    [Console]::Out.Flush()
    Start-Sleep -Milliseconds 750
}
`;

export function createFocusWatcher(
	getWindow: () => BrowserWindow | null,
	isUserHidden: () => boolean = () => false,
	// ExileXP's own process IDs. The overlay stays visible while one of its
	// own windows (Settings, DevTools) is in the foreground.
	getSelfPids: () => ReadonlySet<number> = () => new Set([process.pid]),
	// Called with the game window's rectangle (physical pixels) whenever
	// the game is in the foreground.
	onGameWindow?: (rect: Rect) => void,
) {
	let child: ChildProcess | null = null;
	let enabled = false;
	let lineBuffer = "";
	// Damping: hide only after the foreground has been "not PoE / not us"
	// for 2 consecutive ticks (~1.5 s). Show is immediate so legitimate
	// alt-tabs back to PoE feel responsive. Without this, brief transitional
	// foreground states (the Alt-Tab UI, ExileXP itself flashing through, a
	// tooltip popup) cause a visible blink.
	let consecutiveHideTicks = 0;

	function handleForegroundLine(raw: string) {
		const win = getWindow();
		if (!win || !enabled) return;
		// Respect a manual Ctrl+Shift+H hide — never re-show until the user
		// presses the shortcut again to clear the pin.
		if (isUserHidden()) {
			if (win.isVisible()) win.hide();
			consecutiveHideTicks = 0;
			return;
		}
		const fg = parseForegroundLine(raw);
		if (!fg) return;

		const kind = classifyForeground(fg, getSelfPids());
		if (kind === "poe" && fg.rect) onGameWindow?.(fg.rect);
		const shouldShow = kind !== "other";

		if (shouldShow) {
			consecutiveHideTicks = 0;
			if (!win.isVisible()) win.showInactive(); // showInactive keeps PoE focused
		} else {
			consecutiveHideTicks++;
			if (consecutiveHideTicks >= 2 && win.isVisible()) win.hide();
		}
	}

	function start() {
		if (process.platform !== "win32") return;
		if (child) return;
		try {
			child = spawn(
				"powershell.exe",
				["-NoProfile", "-NonInteractive", "-Command", PS_SCRIPT],
				{ windowsHide: true }
			);
		} catch (e) {
			console.warn("[focusWatcher] failed to spawn PowerShell:", e);
			child = null;
			return;
		}
		child.stdout?.on("data", (chunk: Buffer) => {
			lineBuffer += chunk.toString("utf8");
			const lines = lineBuffer.split(/\r?\n/);
			lineBuffer = lines.pop() ?? "";
			for (const line of lines) handleForegroundLine(line);
		});
		child.on("exit", () => {
			child = null;
		});
	}

	function stop() {
		if (child) {
			try {
				child.kill();
			} catch {
				/* ignore */
			}
			child = null;
		}
		// Always re-show on disable so user isn't left with a hidden overlay.
		const win = getWindow();
		if (win && !win.isVisible()) win.show();
	}

	return {
		setEnabled(next: boolean) {
			enabled = next;
			if (next) start();
			else stop();
		},
		dispose() {
			enabled = false;
			stop();
		},
	};
}
