import { useSyncExternalStore } from "react";
import { defaultData, migrateFromLocalStorage, normalizeData, type AppData } from "./appData";

// A small store for AppData. Loaded once at startup (synchronously, so the
// first render already has the saved position), saved a moment after each
// change through the main process. Outside Electron (plain `vite` in a
// browser) it falls back to localStorage.

const BROWSER_KEY = "exilexp-data";

function loadInitial(): AppData {
	try {
		const raw = window.overlay ? window.overlay.loadDataSync() : localStorage.getItem(BROWSER_KEY);
		if (raw) return normalizeData(JSON.parse(raw));
	} catch (e) {
		console.warn("[store] could not read saved data:", e);
	}
	// First start with the file store: bring over the old localStorage keys.
	const keys: string[] = [];
	for (let i = 0; i < localStorage.length; i++) {
		const k = localStorage.key(i);
		if (k) keys.push(k);
	}
	const migrated = migrateFromLocalStorage((k) => localStorage.getItem(k), keys);
	const data = migrated ?? defaultData();
	persist(data);
	return data;
}

function persist(data: AppData) {
	const json = JSON.stringify(data);
	if (window.overlay) window.overlay.saveData(json);
	else localStorage.setItem(BROWSER_KEY, json);
}

let data: AppData = loadInitial();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function getData(): AppData {
	return data;
}

// Replaces the data with `fn(data)`. Return the same object for no change.
export function update(fn: (d: AppData) => AppData) {
	const next = fn(data);
	if (next === data) return;
	data = next;
	listeners.forEach((l) => l());
	if (saveTimer) clearTimeout(saveTimer);
	saveTimer = setTimeout(() => {
		saveTimer = null;
		persist(data);
	}, 300);
}

// Write now (before quitting or reloading).
export function flush() {
	if (saveTimer) {
		clearTimeout(saveTimer);
		saveTimer = null;
	}
	persist(data);
}

// Replaces everything (import, reset).
export function replaceAll(next: AppData) {
	data = normalizeData(next);
	listeners.forEach((l) => l());
	flush();
}

function subscribe(l: () => void) {
	listeners.add(l);
	return () => listeners.delete(l);
}

export function useAppData(): AppData {
	return useSyncExternalStore(subscribe, getData);
}

window.addEventListener("beforeunload", flush);
