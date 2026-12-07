import type { Detected, GameState, HotkeyStatus, UpdateStatus } from "./types/overlay";

export {};

declare global {
	// Injected at build time by vite.config.ts from package.json#version.
	const __APP_VERSION__: string;

	interface Window {
		overlay?: {
			setClickThrough: (value: boolean) => Promise<boolean>;
			onClickThroughChanged: (callback: (value: boolean) => void) => () => void;
			setWindowHeight: (height: number) => void;
			setMouseInteractive: (interactive: boolean) => void;
			setFocusTracking: (enabled: boolean) => void;
			closeApp: () => void;
			toggleHide: () => void;
			setClientLogPath: (p: string | null) => Promise<string | null>;
			getDefaultClientLogPath: () => Promise<string | null>;
			pickClientLogPath: () => Promise<string | null>;
			onZoneEntered: (cb: (name: string) => void) => () => void;
			onZoneInternal: (cb: (raw: string) => void) => () => void;
			onSceneCleared: (cb: (kind: string) => void) => () => void;
			getGameVersion: () => Promise<string | null>;
			onGameVersion: (cb: (version: string | null) => void) => () => void;
			setLogDebug: (enabled: boolean) => void;
			// Resolves to the folder path, or null if it couldn't be opened.
			openLogDebugFolder: () => Promise<string | null>;
			loadDataSync: () => string | null;
			saveData: (json: string) => void;
			openDataFolder: () => Promise<string | null>;
			getGameState: () => Promise<GameState>;
			onGameState: (cb: (state: GameState) => void) => () => void;
			onDeath: (cb: (name: string) => void) => () => void;
			getDetected: () => Promise<Detected>;
			redetect: () => Promise<Detected>;
			setCollectData: (enabled: boolean) => void;
			openCollectorFolder: () => Promise<string | null>;
			isDev: () => Promise<boolean>;
			setFollowGameMonitor: (enabled: boolean) => void;
			getHotkeyStatus: () => Promise<HotkeyStatus | null>;
			setHotkeys: (map: { clickThrough: string; hide: string }) => Promise<HotkeyStatus>;
			suspendHotkeys: (suspend: boolean) => void;
			getUpdateStatus: () => Promise<UpdateStatus>;
			checkForUpdate: () => Promise<UpdateStatus>;
			installUpdate: () => Promise<void>;
			onUpdateStatus: (cb: (status: UpdateStatus) => void) => () => void;
		};
	}
}
