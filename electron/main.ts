import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, nativeImage, screen, shell, Tray } from "electron";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClientLogTail } from "./clientLogTail.js";
import { createCollector } from "./collector.js";
import type { Rect } from "./focusMatch.js";
import { createFocusWatcher } from "./focusWatcher.js";
import { detectGameInstall, findClientLog, gameDirFromLog, readGameConfig, type GameInstall } from "./gameLocate.js";
import { applyLine, initialGameState, type GameState } from "./gameState.js";
import { createHotkeys } from "./hotkeys.js";
import { createLogDebugWriter } from "./logDebug.js";
import { findCatchUp, findLastArea, findLastCharacter, INTERNAL_TO_DISPLAY } from "./logParser.js";
import { createDataStore } from "./store.js";
import { createUpdater } from "./updater.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Single-instance lock — refuse to spawn a second ExileXP process. If the
// user double-clicks the .exe again while one is already running, surface
// the existing window instead of starting a second copy.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
	app.quit();
	// Halt module evaluation — nothing below should run in the duplicate
	// process. Throwing here is the documented Electron pattern; the
	// `app.quit()` above takes effect on the next tick.
	throw new Error("Another ExileXP instance is already running");
}

let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let clickThrough = false;
let desiredHeight = 390;
let desiredWidth = 460;
// Tracks Ctrl+Shift+H state: when true, the user explicitly hid the window
// and the focus-watcher must not re-show it on the next foreground change.
// Cleared when the user presses Ctrl+Shift+H again to bring the window back.
let userHidden = false;
// Set by clientLogTail when PoE2's [SCENE] is "(null)" or "(unknown)" —
// the player is at character select / between scenes. Cleared when a real
// scene name fires next.
let sceneHidden = false;
// Pending timer for the "scene cleared → hide window" transition. PoE2
// emits a blank [SCENE] for a fraction of a second during every zone
// transition (loading screen) before the new zone name arrives. Hiding
// immediately would cause a visible blink on every TP. We defer the
// hide and cancel it if a real zone arrives within the grace window.
let sceneClearedHideTimer: ReturnType<typeof setTimeout> | null = null;
const SCENE_HIDE_GRACE_MS = 4000;

// ── Game install and Client.txt auto-detection ─────────────────────────────
// Every Steam library, Epic, then the standalone client (gameLocate.ts).

let detectedInstall: GameInstall | null = detectGameInstall();
console.log("[gameLocate]", detectedInstall ?? "not found");

let userClientLogPath: string | null = null;

function getEffectiveClientLogPath(): string | null {
	return userClientLogPath ?? detectedInstall?.logPath ?? null;
}

const isDev = !app.isPackaged;

// ── Window position persistence ───────────────────────────────────────────
// We can't use localStorage from main, so we stash a small JSON file in the
// user's app-data folder. Tracks just (x, y) — width/height stay fixed.

type WindowState = { x: number; y: number };

function windowStatePath() {
	return path.join(app.getPath("userData"), "window-state.json");
}

function loadWindowState(): WindowState | null {
	try {
		const raw = fs.readFileSync(windowStatePath(), "utf8");
		const obj = JSON.parse(raw) as WindowState;
		if (typeof obj.x === "number" && typeof obj.y === "number") return obj;
	} catch {
		/* ignore — missing file or bad json */
	}
	return null;
}

function saveWindowState(state: WindowState) {
	try {
		fs.writeFileSync(windowStatePath(), JSON.stringify(state), "utf8");
	} catch {
		/* ignore */
	}
}

function defaultTopRightPosition(width: number): { x: number; y: number } {
	const { workArea } = screen.getPrimaryDisplay();
	return {
		x: workArea.x + workArea.width - width - 8,
		y: workArea.y + 8,
	};
}

function clampToWorkArea(state: WindowState, width: number, height: number): WindowState {
	const { workArea } = screen.getDisplayMatching({ x: state.x, y: state.y, width, height });
	return {
		x: Math.max(workArea.x, Math.min(state.x, workArea.x + workArea.width - width)),
		y: Math.max(workArea.y, Math.min(state.y, workArea.y + workArea.height - height)),
	};
}

function createWindow() {
	const initialWidth = 460;
	const initialHeight = 390;
	const saved = loadWindowState();
	const initialPos = saved
		? clampToWorkArea(saved, initialWidth, initialHeight)
		: defaultTopRightPosition(initialWidth);

	win = new BrowserWindow({
		width: initialWidth,
		height: initialHeight,
		x: initialPos.x,
		y: initialPos.y,
		frame: false,
		transparent: true,
		resizable: true,
		alwaysOnTop: true,
		skipTaskbar: false,
		backgroundColor: "#00000000",
		webPreferences: {
			preload: path.join(__dirname, "preload.cjs"),
			contextIsolation: true,
			nodeIntegration: false
		}
	});

	// Debounced position save on user-driven window moves.
	let moveTimer: ReturnType<typeof setTimeout> | null = null;
	win.on("move", () => {
		if (!win) return;
		if (moveTimer) clearTimeout(moveTimer);
		moveTimer = setTimeout(() => {
			if (!win) return;
			const [x, y] = win.getPosition();
			saveWindowState({ x, y });
		}, 300);
	});

	win.setAlwaysOnTop(true, "screen-saver");
	win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

	// External http(s) links (e.g. Credits in Settings) open in the user's
	// default browser instead of a new Electron window.
	win.webContents.setWindowOpenHandler(({ url }) => {
		if (url.startsWith("http://") || url.startsWith("https://")) {
			shell.openExternal(url);
		}
		return { action: "deny" };
	});

	// Block user drag-resize by setting min == max to the current size.
	// Updated whenever the IPC handler resizes the window.
	win.setMinimumSize(desiredWidth, desiredHeight);
	win.setMaximumSize(desiredWidth, desiredHeight);

	if (isDev) {
		win.loadURL("http://localhost:5173");
		win.webContents.openDevTools({ mode: "detach" });
	} else {
		win.loadFile(path.join(__dirname, "../dist/index.html"));
	}
}

// ── Follow the game's monitor ─────────────────────────────────────────────
// When the game shows up on a different monitor than the overlay, move the
// overlay there, keeping its offset from the monitor's top-right corner.
// Only once per change of the game's monitor, so the user can still drag
// the overlay anywhere afterwards.
let followGameMonitor = true;
let lastGameDisplayId: number | null = null;

function onGameWindow(physical: Rect) {
	if (!win || !followGameMonitor) return;
	const center = screen.screenToDipPoint({
		x: physical.x + Math.round(physical.width / 2),
		y: physical.y + Math.round(physical.height / 2),
	});
	const gameDisplay = screen.getDisplayNearestPoint(center);
	if (gameDisplay.id === lastGameDisplayId) return;
	lastGameDisplayId = gameDisplay.id;
	const bounds = win.getBounds();
	const overlayDisplay = screen.getDisplayMatching(bounds);
	if (overlayDisplay.id === gameDisplay.id) return;
	const from = overlayDisplay.workArea;
	const to = gameDisplay.workArea;
	const offsetRight = from.x + from.width - (bounds.x + bounds.width);
	const offsetTop = bounds.y - from.y;
	const x = Math.max(to.x, to.x + to.width - bounds.width - Math.max(0, offsetRight));
	const y = Math.min(to.y + Math.max(0, offsetTop), to.y + to.height - bounds.height);
	console.log(`[overlay] game is on display ${gameDisplay.id}; moving overlay there`);
	win.setPosition(Math.round(x), Math.round(Math.max(to.y, y)));
}

// Toggle window visibility from outside the renderer (tray-icon click,
// global shortcut, etc.). Mirrors the Ctrl+Shift+H behaviour: hiding pins
// `userHidden = true`; showing clears the pin so focus-watcher resumes.
function toggleWindowVisible() {
	if (!win) return;
	if (win.isVisible()) {
		userHidden = true;
		win.hide();
	} else {
		userHidden = false;
		win.show();
	}
	updateTrayMenu();
}

// Resolve the tray icon path — checked relative to dist-electron in dev,
// then relative to resources in a packaged app.
function resolveTrayIconPath(): string | null {
	const candidates = [
		path.join(__dirname, "../build/icon.ico"),
		path.join(process.resourcesPath ?? "", "icon.ico"),
		path.join(__dirname, "icon.ico"),
	];
	for (const p of candidates) {
		if (fs.existsSync(p)) return p;
	}
	return null;
}

function buildTrayMenu(): Menu {
	const isVisible = win?.isVisible() ?? false;
	return Menu.buildFromTemplate([
		{ label: isVisible ? "Hide overlay" : "Show overlay", click: toggleWindowVisible },
		{ type: "separator" },
		{
			label: "Quit ExileXP",
			click: () => {
				app.quit();
			},
		},
	]);
}

function updateTrayMenu() {
	if (tray) tray.setContextMenu(buildTrayMenu());
}

function createTray() {
	const iconPath = resolveTrayIconPath();
	if (!iconPath) {
		console.warn("[tray] icon not found — skipping tray creation");
		return;
	}
	const image = nativeImage.createFromPath(iconPath);
	tray = new Tray(image);
	tray.setToolTip("ExileXP");
	tray.setContextMenu(buildTrayMenu());
	tray.on("click", toggleWindowVisible);
	// Keep the menu's "Show / Hide" label in sync as visibility changes.
	if (win) {
		win.on("show", updateTrayMenu);
		win.on("hide", updateTrayMenu);
	}
}

// When a second .exe is launched while we already hold the lock, Electron
// notifies us instead of starting a new process. Surface the existing
// window so the user knows the app is already running.
app.on("second-instance", () => {
	if (!win) return;
	userHidden = false; // clear any sticky Ctrl+Shift+H pin
	if (win.isMinimized()) win.restore();
	if (!win.isVisible()) win.show();
	win.focus();
});

app.whenReady().then(() => {
	if (process.platform === "win32") {
		app.setAppUserModelId("com.exilexp.overlay");
	}

	createWindow();
	createTray();

	// Foreground-process watcher (Windows only) — toggled by the renderer.
	// We pass an `isHidden` predicate so the watcher refuses to re-show the
	// window when the user manually hid it OR when the player is at PoE2's
	// character select / between-scene transition.
	const focusWatcher = createFocusWatcher(
		() => win,
		() => userHidden || sceneHidden,
		// Main process (owns the BrowserWindows) plus every helper process.
		() => new Set([process.pid, ...app.getAppMetrics().map((m) => m.pid)]),
		onGameWindow,
	);

	// Saved data (progress, settings), written by the renderer.
	const dataStore = createDataStore(app.getPath("userData"));
	ipcMain.on("overlay:load-data", (event) => {
		event.returnValue = dataStore.read();
	});
	ipcMain.on("overlay:save-data", (_event, json: string) => dataStore.write(json));
	ipcMain.handle("overlay:open-data-folder", async () => {
		const err = await shell.openPath(app.getPath("userData"));
		return err === "" ? app.getPath("userData") : null;
	});

	// Data collector for the 1.0 data job. Dev builds write into the repo.
	const collector = createCollector(
		isDev ? path.join(app.getAppPath(), "research", "poe2-1.0", "raw") : path.join(app.getPath("userData"), "collector"),
	);

	// What the log says about the game (area, character, deaths).
	let gameState: GameState = initialGameState();
	function setGameState(next: GameState) {
		if (next === gameState) return;
		gameState = next;
		win?.webContents.send("overlay:game-state", gameState);
	}

	// Client.txt tail — instantiate after window is created. Hook scene
	// transitions so character select / loading screens hide the overlay
	// immediately (without waiting for the next 750 ms focus-watcher tick).
	// Log-debug mode (Settings): unmatched Client.txt lines go to a file.
	const logDebug = createLogDebugWriter(path.join(app.getPath("userData"), "log-debug"));

	// Game version from Client.txt ("0.5.5h"), compared by the renderer with
	// each profile's patch. Kept here so a renderer that loads after the tail
	// started can still ask for it.
	let gameVersion: string | null = null;

	const logTail = createClientLogTail(getEffectiveClientLogPath, win!, {
		onUnmatchedLine: (line) => logDebug.write(line),
		onGameVersion: (version) => {
			gameVersion = version;
			setGameState({ ...gameState, version });
			win?.webContents.send("overlay:game-version", version);
		},
		onLine: (line, parsed) => {
			setGameState(applyLine(gameState, parsed, Date.now()));
			if (parsed.kind === "death" && (!gameState.character || parsed.name === gameState.character.name)) {
				win?.webContents.send("overlay:death", parsed.name);
			}
			collector.ingest(line, parsed);
		},
		onHistory: (lines) => {
			// Character and current area from the log so far.
			const character = findLastCharacter(lines);
			const catchUp = findCatchUp(lines.slice(-4000));
			const lastArea = findLastArea(lines.slice(-4000));
			let area: GameState["area"] = null;
			if (catchUp && catchUp.kind !== "scene-cleared") {
				const name = catchUp.kind === "internal" ? (catchUp.mapped ?? catchUp.id) : catchUp.name;
				const id = catchUp.kind === "internal" ? catchUp.id : (lastArea?.id ?? null);
				const level = catchUp.kind === "internal" ? catchUp.level : (lastArea?.level ?? null);
				area = { id, level, name, mappedName: id ? (INTERNAL_TO_DISPLAY[id] ?? null) : null, since: Date.now(), awaitingName: false };
			}
			setGameState({ ...gameState, character, area, deaths: 0 });
		},
		onSceneCleared: ({ immediate }) => {
			// Catch-up scan at startup passes immediate=true (player is
			// already at character-select); hide right away so the overlay
			// doesn't flash on screen during the grace window. Live events
			// defer: PoE2 fires a blank SCENE during every zone transition
			// (loading screen) for ~1-2 s before the new zone name, and
			// hiding immediately causes a visible flicker on every TP.
			// We wait SCENE_HIDE_GRACE_MS; if a real zone arrives in that
			// window, onZoneEntered cancels the pending hide.
			if (sceneClearedHideTimer) clearTimeout(sceneClearedHideTimer);
			if (immediate) {
				sceneClearedHideTimer = null;
				sceneHidden = true;
				if (win?.isVisible()) win.hide();
				return;
			}
			sceneClearedHideTimer = setTimeout(() => {
				sceneClearedHideTimer = null;
				sceneHidden = true;
				if (win?.isVisible()) win.hide();
			}, SCENE_HIDE_GRACE_MS);
		},
		onZoneEntered: () => {
			// Cancel any pending hide from a transient blank-scene that
			// preceded this real zone — the player has finished loading
			// into a real area, so we want to stay visible.
			if (sceneClearedHideTimer) {
				clearTimeout(sceneClearedHideTimer);
				sceneClearedHideTimer = null;
			}
			sceneHidden = false;
			// Don't force-show here — focusWatcher's next tick will pick this
			// up and only show if PoE2 / ExileXP is the foreground window.
		},
	});
	logTail.start();

	const hotkeys = createHotkeys({
		clickThrough: () => {
			if (!win) return;
			clickThrough = !clickThrough;
			win.setIgnoreMouseEvents(clickThrough, { forward: true });
			win.webContents.send("overlay:click-through", clickThrough);
		},
		hide: toggleWindowVisible,
	});
	hotkeys.apply(dataStore.readHotkeys());
	ipcMain.handle("overlay:get-hotkey-status", () => hotkeys.getStatus());
	ipcMain.handle("overlay:set-hotkeys", (_event, map: { clickThrough?: string; hide?: string }) => hotkeys.apply(map));
	// While the user records a new shortcut, the old ones must not fire.
	ipcMain.on("overlay:suspend-hotkeys", (_event, suspend: boolean) => {
		if (suspend) globalShortcut.unregisterAll();
		else hotkeys.apply(dataStore.readHotkeys());
	});

	ipcMain.handle("overlay:get-game-state", () => gameState);

	// Everything detected about the game, for Settings.
	function detected() {
		const logPath = getEffectiveClientLogPath();
		return {
			install: detectedInstall,
			logPath,
			manual: userClientLogPath !== null,
			gameDir: logPath ? gameDirFromLog(logPath) : (detectedInstall?.gameDir ?? null),
			config: readGameConfig(app.getPath("documents")),
			knownAreaIds: Object.keys(INTERNAL_TO_DISPLAY).length,
		};
	}
	ipcMain.handle("overlay:get-detected", () => detected());
	ipcMain.handle("overlay:redetect", () => {
		detectedInstall = detectGameInstall();
		logTail.restart();
		return detected();
	});

	ipcMain.on("overlay:set-collect-data", (_event, enabled: boolean) => collector.setEnabled(Boolean(enabled)));
	ipcMain.handle("overlay:open-collector-folder", async () => {
		fs.mkdirSync(collector.dir, { recursive: true });
		const err = await shell.openPath(collector.dir);
		return err === "" ? collector.dir : null;
	});
	ipcMain.handle("overlay:is-dev", () => isDev);
	ipcMain.on("overlay:set-follow-game-monitor", (_event, enabled: boolean) => {
		followGameMonitor = Boolean(enabled);
		lastGameDisplayId = null;
	});

	const updater = createUpdater(() => win);
	ipcMain.handle("overlay:check-for-update", () => updater.check());
	ipcMain.handle("overlay:get-update-status", () => updater.getStatus());
	ipcMain.handle("overlay:install-update", () => updater.install());
	setTimeout(() => void updater.check(), 10_000);

	// Also expose the same toggle to the renderer so the clickable
	// "Ctrl+Shift+H(ide)" hint in the header can drive it.
	ipcMain.on("overlay:toggle-hide", toggleWindowVisible);

	ipcMain.on("overlay:set-height", (_event, height: number) => {
		if (!win) return;
		const [width] = win.getSize();
		const [, winY] = win.getPosition();
		const { workArea } = screen.getDisplayMatching(win.getBounds()) ?? screen.getPrimaryDisplay();
		const maxH = workArea.y + workArea.height - winY - 8;
		const newH = Math.min(Math.max(Math.ceil(height), 80), maxH);
		// Briefly drop the min/max lock so setSize can change the window size,
		// then re-pin to the new dimensions so the user still can't drag-resize.
		win.setMinimumSize(0, 0);
		win.setMaximumSize(0, 0);
		win.setSize(width, newH);
		win.setMinimumSize(width, newH);
		win.setMaximumSize(width, newH);
		desiredHeight = newH;
		desiredWidth = width;
		const [actualW, actualH] = win.getSize();
		console.log(`[overlay] resize requested=${height} → applied=${newH}, actual=${actualW}x${actualH}`);
	});

	ipcMain.handle("overlay:set-click-through", (_event, value: boolean) => {
		if (!win) return false;

		clickThrough = value;
		win.setIgnoreMouseEvents(clickThrough, { forward: true });
		win.webContents.send("overlay:click-through", clickThrough);

		return clickThrough;
	});

	// Renderer-driven temporary override: when the user has click-through ON but the
	// cursor is hovering an "always interactive" hot zone (e.g. the click-through
	// button itself), the renderer asks main to temporarily process mouse events so
	// the button stays clickable. When the cursor leaves the hot zone we revert.
	ipcMain.on("overlay:set-mouse-interactive", (_event, interactive: boolean) => {
		if (!win) return;
		const shouldIgnore = clickThrough && !interactive;
		win.setIgnoreMouseEvents(shouldIgnore, { forward: true });
	});

	ipcMain.handle("overlay:set-client-log-path", (_event, p: string | null) => {
		userClientLogPath = p && p.trim() !== "" ? p.trim() : null;
		logTail.restart();
		return getEffectiveClientLogPath();
	});

	ipcMain.handle("overlay:get-default-client-log-path", () => {
		return detectedInstall?.logPath ?? null;
	});

	ipcMain.handle("overlay:get-game-version", () => gameVersion);

	ipcMain.on("overlay:set-log-debug", (_event, enabled: boolean) => {
		logDebug.setEnabled(Boolean(enabled));
	});

	ipcMain.handle("overlay:open-log-debug-folder", async () => {
		fs.mkdirSync(logDebug.dir, { recursive: true });
		const err = await shell.openPath(logDebug.dir);
		return err === "" ? logDebug.dir : null;
	});

	ipcMain.on("overlay:set-focus-tracking", (_event, enabled: boolean) => {
		focusWatcher.setEnabled(Boolean(enabled));
	});

	ipcMain.on("overlay:close-app", () => {
		focusWatcher.dispose();
		logDebug.dispose();
		collector.dispose();
		app.quit();
	});
	app.on("before-quit", () => collector.dispose());

	// Open a folder picker. User selects a PoE2 install folder (or its parent or `logs/`)
	// and we derive Client.txt from there. Returns the resolved Client.txt path on success,
	// the string "not-found" if a folder was chosen but Client.txt couldn't be located,
	// or null if the dialog was cancelled.
	ipcMain.handle("overlay:pick-client-log-path", async () => {
		if (!win) return null;
		const result = await dialog.showOpenDialog(win, {
			title: "Select Path of Exile 2 folder",
			properties: ["openDirectory"],
		});
		if (result.canceled || result.filePaths.length === 0) return null;
		const picked = result.filePaths[0];
		// Try common layouts relative to what the user picked: the game
		// folder, its logs folder, steamapps/common or steamapps.
		const found = [
			picked,
			path.dirname(picked),
			path.join(picked, "Path of Exile 2"),
			path.join(picked, "common", "Path of Exile 2"),
		]
			.map((dir) => findClientLog(dir))
			.find((p): p is string => p !== null);
		if (!found) return "not-found";
		userClientLogPath = found;
		logTail.restart();
		return found;
	});
});

app.on("window-all-closed", () => {
	if (process.platform !== "darwin") {
		app.quit();
	}
});

app.on("will-quit", () => {
	globalShortcut.unregisterAll();
	if (tray) {
		try {
			tray.destroy();
		} catch {
			/* ignore */
		}
		tray = null;
	}
});