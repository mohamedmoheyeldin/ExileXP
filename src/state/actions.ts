import type { ActId, ProfileId } from "../types/guide";
import { getMergedGuide } from "../lib/profile";
import { actOrder, catchUpTo, findFirstUncompleted, type GuidePos } from "../lib/guideNav";
import { BASE_PROFILE, profileForClass, profiles } from "../data/profiles";
import { normalizeZoneName } from "../lib/zoneLookup";
import { DEFAULT_CHARACTER, defaultData, slotKey, type AppData, type RunStats, type Settings, type Slot } from "./appData";
import { getData, replaceAll, update } from "./store";

// Every change to the saved data goes through here, so components and hooks
// stay free of storage details.

// ── Reading ────────────────────────────────────────────────────────────────

export function profileOf(d: AppData, character = d.activeCharacter): ProfileId {
	const p = d.characters[character]?.profile;
	return p && profiles.some((x) => x.id === p) ? p : BASE_PROFILE;
}

export function slotOf(d: AppData, profile = profileOf(d), character = d.activeCharacter): Slot {
	return d.slots[slotKey(profile, character)] ?? { completed: {}, zoneByAct: {} };
}

// ── Helpers ────────────────────────────────────────────────────────────────

function withSlot(d: AppData, fn: (s: Slot) => Slot): AppData {
	const profile = profileOf(d);
	const key = slotKey(profile, d.activeCharacter);
	return { ...d, slots: { ...d.slots, [key]: fn(slotOf(d, profile)) } };
}

// With no saved position yet, start at the first unfinished zone.
function withStartPosition(d: AppData): AppData {
	const profile = profileOf(d);
	const slot = slotOf(d, profile);
	if (Object.keys(slot.zoneByAct).length > 0) return d;
	const target = findFirstUncompleted(getMergedGuide(profile), slot.completed);
	if (!target) return d;
	return {
		...withSlot(d, (s) => ({ ...s, zoneByAct: { [target.actId]: target.zoneIndex } })),
		settings: { ...d.settings, activeAct: target.actId },
	};
}

// ── Settings ───────────────────────────────────────────────────────────────

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
	update((d) => (d.settings[key] === value ? d : { ...d, settings: { ...d.settings, [key]: value } }));
}

// ── Progress and position ──────────────────────────────────────────────────

export function toggleTask(id: string) {
	update((d) => withSlot(d, (s) => ({ ...s, completed: { ...s.completed, [id]: !s.completed[id] } })));
}

export function setTasks(ids: string[], done: boolean) {
	update((d) =>
		withSlot(d, (s) => {
			const completed = { ...s.completed };
			for (const id of ids) completed[id] = done;
			return { ...s, completed };
		}),
	);
}

export function goTo(pos: GuidePos) {
	update((d) => {
		const next = withSlot(d, (s) => ({ ...s, zoneByAct: { ...s.zoneByAct, [pos.actId]: pos.zoneIndex } }));
		return { ...next, settings: { ...next.settings, activeAct: pos.actId } };
	});
}

export function selectAct(actId: ActId) {
	setSetting("activeAct", actId);
}

export function catchUp(pos: GuidePos) {
	update((d) => {
		const guide = getMergedGuide(profileOf(d));
		return withSlot(d, (s) => ({ ...s, completed: catchUpTo(guide, pos, s.completed) }));
	});
}

// ── Characters and profiles ────────────────────────────────────────────────

export function setProfile(profile: ProfileId) {
	update((d) => {
		const rec = d.characters[d.activeCharacter] ?? { profile, createdAt: Date.now() };
		const next = { ...d, characters: { ...d.characters, [d.activeCharacter]: { ...rec, profile } } };
		return withStartPosition(next);
	});
}

// Switches to a character, creating it if new. A new character gets the
// profile for its class (from the log) or the current one.
export function switchCharacter(name: string, opts: { className?: string; level?: number; fromLog?: boolean } = {}) {
	const trimmed = name.trim();
	if (!trimmed) return;
	update((d) => {
		const existing = d.characters[trimmed];
		const rec = existing
			? { ...existing, className: opts.className ?? existing.className, level: opts.level ?? existing.level }
			: {
					profile: opts.className ? profileForClass(opts.className) : profileOf(d),
					className: opts.className,
					level: opts.level,
					createdAt: Date.now(),
					fromLog: opts.fromLog,
				};
		const changed = d.activeCharacter !== trimmed || !existing || rec.className !== existing.className || rec.level !== existing.level;
		if (!changed) return d;
		return withStartPosition({ ...d, activeCharacter: trimmed, characters: { ...d.characters, [trimmed]: rec } });
	});
}

export function deleteCharacter(name: string) {
	update((d) => {
		if (!d.characters[name]) return d;
		const characters = { ...d.characters };
		delete characters[name];
		const slots = Object.fromEntries(Object.entries(d.slots).filter(([k]) => !k.endsWith(`:${name}`)));
		const runs = { ...d.runs };
		delete runs[name];
		const activeCharacter = d.activeCharacter === name ? (Object.keys(characters)[0] ?? DEFAULT_CHARACTER) : d.activeCharacter;
		return { ...d, characters, slots, runs, activeCharacter };
	});
}

export function resetCharacter() {
	update((d) => {
		const slots = { ...d.slots };
		delete slots[slotKey(profileOf(d), d.activeCharacter)];
		const runs = { ...d.runs };
		delete runs[d.activeCharacter];
		return withStartPosition({ ...d, slots, runs });
	});
}

export function resetEverything() {
	replaceAll(defaultData());
}

// ── Zones the guide doesn't know ───────────────────────────────────────────

export function learnZone(areaId: string, zoneName: string) {
	update((d) => ({ ...d, learnedZones: { ...d.learnedZones, [areaId]: zoneName } }));
}

export function forgetZone(areaId: string) {
	update((d) => {
		const learnedZones = { ...d.learnedZones };
		delete learnedZones[areaId];
		return { ...d, learnedZones };
	});
}

export function clearLearnedZones() {
	update((d) => ({ ...d, learnedZones: {} }));
}

export function setZoneNote(zoneName: string, text: string) {
	const key = normalizeZoneName(zoneName);
	update((d) => {
		const zoneNotes = { ...d.zoneNotes };
		if (text.trim()) zoneNotes[key] = text;
		else delete zoneNotes[key];
		return { ...d, zoneNotes };
	});
}

export function zoneNoteOf(d: AppData, zoneName: string): string {
	return d.zoneNotes[normalizeZoneName(zoneName)] ?? "";
}

// ── Run timer, splits and deaths ───────────────────────────────────────────

const MAX_AREA_MS = 30 * 60 * 1000; // an area counts for at most 30 min (AFK)

function withRun(d: AppData, fn: (r: RunStats) => RunStats): AppData {
	const r = d.runs[d.activeCharacter] ?? { startedAt: Date.now(), elapsedMs: 0, actStarts: {}, deaths: {} };
	return { ...d, runs: { ...d.runs, [d.activeCharacter]: fn(r) } };
}

export function addAreaTime(ms: number) {
	if (ms <= 0) return;
	update((d) => withRun(d, (r) => ({ ...r, elapsedMs: r.elapsedMs + Math.min(ms, MAX_AREA_MS) })));
}

export function recordDeath(actId: ActId) {
	update((d) => withRun(d, (r) => ({ ...r, deaths: { ...r.deaths, [actId]: (r.deaths[actId] ?? 0) + 1 } })));
}

// First time the run reaches an act: note the split, and keep the best.
export function recordActStart(actId: ActId, elapsedMs: number) {
	update((d) => {
		const run = d.runs[d.activeCharacter];
		if (run?.actStarts[actId] !== undefined) return d;
		const next = withRun(d, (r) => ({ ...r, actStarts: { ...r.actStarts, [actId]: elapsedMs } }));
		const best = d.bestActStarts[actId];
		// Act 1 always starts at 0, so it isn't a split worth keeping.
		if (actOrder(getMergedGuide(profileOf(d)), actId) <= 0 || (best !== undefined && best <= elapsedMs)) return next;
		return { ...next, bestActStarts: { ...next.bestActStarts, [actId]: elapsedMs } };
	});
}

export function resetRun() {
	update((d) => {
		const runs = { ...d.runs };
		delete runs[d.activeCharacter];
		return { ...d, runs };
	});
}

// ── Import / export ────────────────────────────────────────────────────────

export function exportJson(): string {
	return JSON.stringify({ app: "exilexp", exportedAt: new Date().toISOString(), data: getData() }, null, 2);
}

// Accepts the JSON export, or the same JSON base64-encoded.
export function importText(text: string): boolean {
	const trimmed = text.trim();
	for (const candidate of [trimmed, safeAtob(trimmed)]) {
		if (!candidate) continue;
		try {
			const parsed = JSON.parse(candidate) as { app?: string; data?: AppData };
			if (parsed.app === "exilexp" && parsed.data) {
				replaceAll(parsed.data);
				return true;
			}
		} catch {
			/* try the next form */
		}
	}
	return false;
}

// Base64 of the JSON export (UTF-8 safe), for pasting into chat.
export function exportBase64(): string {
	const bytes = new TextEncoder().encode(exportJson());
	let bin = "";
	for (const b of bytes) bin += String.fromCharCode(b);
	return btoa(bin);
}

function safeAtob(s: string): string | null {
	try {
		return new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
	} catch {
		return null;
	}
}
