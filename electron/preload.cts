import { contextBridge, ipcRenderer } from "electron";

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
	onSceneCleared: (cb: (kind: string) => void) => {
		const handler = (_event: unknown, kind: string) => cb(kind);
		ipcRenderer.on("overlay:scene-cleared", handler);
		return () => {
			ipcRenderer.removeListener("overlay:scene-cleared", handler);
		};
	},
});
