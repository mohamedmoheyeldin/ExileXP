import { useEffect, useRef, useState } from "react";
import type { Settings } from "../state/appData";

// Pushes the settings the main process acts on, whenever they change.
// Returns whether this is a dev build (decides the collector's default).
export function useMainSync(settings: Settings): { isDev: boolean } {
	const [isDev, setIsDev] = useState(false);
	useEffect(() => {
		window.overlay?.isDev().then((v) => setIsDev(Boolean(v)));
	}, []);

	const collect = settings.collectData ?? isDev;
	useEffect(() => window.overlay?.setFocusTracking(settings.focusTracking), [settings.focusTracking]);
	useEffect(() => window.overlay?.setLogDebug(settings.logDebug), [settings.logDebug]);
	useEffect(() => window.overlay?.setCollectData(collect), [collect]);
	useEffect(() => window.overlay?.setFollowGameMonitor(settings.followGameMonitor), [settings.followGameMonitor]);
	// A Client.txt override restarts the tail, so only send real changes.
	// Main starts with no override ("").
	const sentPath = useRef("");
	useEffect(() => {
		if (settings.clientLogPath === sentPath.current) return;
		sentPath.current = settings.clientLogPath;
		window.overlay?.setClientLogPath(settings.clientLogPath || null);
	}, [settings.clientLogPath]);

	return { isDev };
}
