import { contextBridge, ipcRenderer } from "electron";

// Subscribes to a main → renderer channel; returns the unsubscribe function.
function on<T>(channel: string, cb: (value: T) => void) {
	const handler = (_event: unknown, value: T) => cb(value);
	ipcRenderer.on(channel, handler);
	return () => {
		ipcRenderer.removeListener(channel, handler);
	};
}

contextBridge.exposeInMainWorld("overlay", {
	setClickThrough: (value: boolean) => ipcRenderer.invoke("overlay:set-click-through", value),
	onClickThroughChanged: (callback: (value: boolean) => void) => {
		const handler = (_event: unknown, value: boolean) => callback(value);

		ipcRenderer.on("overlay:click-through", handler);

		return () => {
			ipcRenderer.removeListener("overlay:click-through", handler);
		};
	},
	setWindowHeight: (height: number) => ipcRenderer.send("overlay:set-height", height),
	setMouseInteractive: (interactive: boolean) => ipcRenderer.send("overlay:set-mouse-interactive", interactive),
	setFocusTracking: (enabled: boolean) => ipcRenderer.send("overlay:set-focus-tracking", enabled),
	closeApp: () => ipcRenderer.send("overlay:close-app"),
	toggleHide: () => ipcRenderer.send("overlay:toggle-hide"),
	setClientLogPath: (p: string | null) => ipcRenderer.invoke("overlay:set-client-log-path", p),
	getDefaultClientLogPath: () => ipcRenderer.invoke("overlay:get-default-client-log-path"),
	pickClientLogPath: () => ipcRenderer.invoke("overlay:pick-client-log-path"),
	onZoneEntered: (cb: (name: string) => void) => {
		const handler = (_event: unknown, name: string) => cb(name);
		ipcRenderer.on("overlay:zone-entered", handler);
		return () => {
			ipcRenderer.removeListener("overlay:zone-entered", handler);
		};
	},
	onZoneInternal: (cb: (raw: string) => void) => {
		const handler = (_event: unknown, raw: string) => cb(raw);
		ipcRenderer.on("overlay:zone-internal", handler);
		return () => {
			ipcRenderer.removeListener("overlay:zone-internal", handler);
		};
	},
	getGameVersion: () => ipcRenderer.invoke("overlay:get-game-version"),
	onGameVersion: (cb: (version: string | null) => void) => {
		const handler = (_event: unknown, version: string | null) => cb(version);
		ipcRenderer.on("overlay:game-version", handler);
		return () => {
			ipcRenderer.removeListener("overlay:game-version", handler);
		};
	},
	setLogDebug: (enabled: boolean) => ipcRenderer.send("overlay:set-log-debug", enabled),
	openLogDebugFolder: () => ipcRenderer.invoke("overlay:open-log-debug-folder"),
	// Saved data (synchronous so the first render has it).
	loadDataSync: (): string | null => ipcRenderer.sendSync("overlay:load-data"),
	saveData: (json: string) => ipcRenderer.send("overlay:save-data", json),
	openDataFolder: () => ipcRenderer.invoke("overlay:open-data-folder"),
	getGameState: () => ipcRenderer.invoke("overlay:get-game-state"),
	onGameState: (cb: (state: unknown) => void) => on("overlay:game-state", cb),
	onDeath: (cb: (name: string) => void) => on("overlay:death", cb),
	getDetected: () => ipcRenderer.invoke("overlay:get-detected"),
	redetect: () => ipcRenderer.invoke("overlay:redetect"),
	setCollectData: (enabled: boolean) => ipcRenderer.send("overlay:set-collect-data", enabled),
	openCollectorFolder: () => ipcRenderer.invoke("overlay:open-collector-folder"),
	isDev: () => ipcRenderer.invoke("overlay:is-dev"),
	setFollowGameMonitor: (enabled: boolean) => ipcRenderer.send("overlay:set-follow-game-monitor", enabled),
	getHotkeyStatus: () => ipcRenderer.invoke("overlay:get-hotkey-status"),
	setHotkeys: (map: { clickThrough: string; hide: string }) => ipcRenderer.invoke("overlay:set-hotkeys", map),
	suspendHotkeys: (suspend: boolean) => ipcRenderer.send("overlay:suspend-hotkeys", suspend),
	getUpdateStatus: () => ipcRenderer.invoke("overlay:get-update-status"),
	checkForUpdate: () => ipcRenderer.invoke("overlay:check-for-update"),
	installUpdate: () => ipcRenderer.invoke("overlay:install-update"),
	onUpdateStatus: (cb: (status: unknown) => void) => on("overlay:update-status", cb),
	onSceneCleared: (cb: (kind: string) => void) => {
		const handler = (_event: unknown, kind: string) => cb(kind);
		ipcRenderer.on("overlay:scene-cleared", handler);
		return () => {
			ipcRenderer.removeListener("overlay:scene-cleared", handler);
		};
	},
});
