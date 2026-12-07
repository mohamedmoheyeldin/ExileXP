import fs from "node:fs";
import path from "node:path";
import { lineTime, parseLine, type ParsedLine } from "./logParser.js";
import { stripAddresses } from "./logSanitize.js";

// "Collect game data" (Settings): while the tail runs, gather what's needed
// to update the guide from real play — area IDs and levels, level-ups and
// deaths, NPC speech and lines the parser doesn't know — into four JSON
// files. The /collect-1.0-data command (.claude/commands) turns them into
// findings and proposed data changes. See docs/ROADMAP.md, "1.0 data
// collection job".
//
// Privacy: player chat is never stored (parseLine drops it), addresses are
// stripped from everything, and the files stay on this PC.

// Lines older than this are pre-1.0 and ignored.
export const COLLECT_FROM = new Date(2026, 11, 11).getTime();

const MAX_NPC = 500;
const MAX_UNKNOWN = 300;
const MAX_EVENTS = 5000;

export type AreaRecord = {
	id: string;
	name: string | null; // display name from the [SCENE] line that followed
	level: number; // area level from the most recent visit
	levels: number[]; // every distinct area level seen
	firstSeen: string;
	lastSeen: string;
	visits: number;
	order: number; // 1 = first area entered
	mapped: boolean; // already in INTERNAL_TO_DISPLAY
};

export type CharacterEvent =
	| { type: "level-up"; at: string; name: string; className: string; level: number; areaId: string | null; areaName: string | null }
	| { type: "death"; at: string; name: string; areaId: string | null; areaName: string | null };

export type NpcLine = { at: string; speaker: string; text: string; areaId: string | null; areaName: string | null };

export type UnknownLine = { pattern: string; example: string; count: number; firstSeen: string; lastSeen: string };

export type CollectorData = {
	areas: Record<string, AreaRecord>;
	events: CharacterEvent[];
	npc: NpcLine[];
	unknown: Record<string, UnknownLine>;
};

export const FILES = {
	areas: "areas.json",
	events: "character-events.json",
	npc: "npc-dialogue.json",
	unknown: "unknown-lines.json",
} as const;

export function emptyData(): CollectorData {
	return { areas: {}, events: [], npc: [], unknown: {} };
}

// Message part of a log line, without the date/time/counter/hash prefix.
function messageOf(line: string): string {
	return line.replace(/^\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d \d+ [0-9a-f]+ \[\w+ Client \d+\] ?/, "").trim();
}

// Digits → "#" so lines that differ only by numbers count as one pattern.
function patternOf(message: string): string {
	return message.replace(/\d+/g, "#");
}

function iso(ms: number): string {
	return new Date(ms).toISOString();
}

// Pure aggregation: feed it log lines, read `data`.
export function createCollectorState(data: CollectorData = emptyData(), from = COLLECT_FROM) {
	let currentArea: string | null = null;
	let pendingNameFor: string | null = null;

	function areaName(): string | null {
		return currentArea ? (data.areas[currentArea]?.name ?? null) : null;
	}

	function push<T>(list: T[], item: T, max: number) {
		list.push(item);
		if (list.length > max) list.splice(0, list.length - max);
	}

	function ingest(rawLine: string, parsed: ParsedLine = parseLine(rawLine)): boolean {
		const t = lineTime(rawLine);
		if (t === null || t < from) return false;
		const at = iso(t);
		switch (parsed.kind) {
			case "internal": {
				const existing = data.areas[parsed.id];
				if (existing) {
					existing.visits++;
					existing.lastSeen = at;
					existing.level = parsed.level;
					if (!existing.levels.includes(parsed.level)) existing.levels.push(parsed.level);
					existing.mapped = parsed.mapped !== null;
				} else {
					data.areas[parsed.id] = {
						id: parsed.id,
						name: null,
						level: parsed.level,
						levels: [parsed.level],
						firstSeen: at,
						lastSeen: at,
						visits: 1,
						order: Object.keys(data.areas).length + 1,
						mapped: parsed.mapped !== null,
					};
				}
				currentArea = parsed.id;
				pendingNameFor = parsed.id;
				return true;
			}
			case "scene":
			case "zone":
				if (pendingNameFor && data.areas[pendingNameFor]) {
					data.areas[pendingNameFor].name ??= parsed.name;
					pendingNameFor = null;
					return true;
				}
				return false;
			case "level-up":
				push(data.events, { type: "level-up", at, name: parsed.name, className: parsed.className, level: parsed.level, areaId: currentArea, areaName: areaName() }, MAX_EVENTS);
				return true;
			case "death":
				push(data.events, { type: "death", at, name: parsed.name, areaId: currentArea, areaName: areaName() }, MAX_EVENTS);
				return true;
			case "npc":
				push(data.npc, { at, speaker: parsed.speaker, text: stripAddresses(parsed.text), areaId: currentArea, areaName: areaName() }, MAX_NPC);
				return true;
			case "unmatched": {
				// Only INFO lines: that's where gameplay messages live. DEBUG
				// lines are engine noise.
				if (!/\[INFO Client \d+\]/.test(rawLine)) return false;
				const message = stripAddresses(messageOf(rawLine));
				if (!message) return false;
				const pattern = patternOf(message);
				const u = data.unknown[pattern];
				if (u) {
					u.count++;
					u.lastSeen = at;
				} else if (Object.keys(data.unknown).length < MAX_UNKNOWN) {
					data.unknown[pattern] = { pattern, example: message, count: 1, firstSeen: at, lastSeen: at };
				}
				return true;
			}
			default:
				return false;
		}
	}

	return { data, ingest };
}

function readJson<T>(file: string, fallback: T): T {
	try {
		return JSON.parse(fs.readFileSync(file, "utf8")) as T;
	} catch {
		return fallback;
	}
}

// Loads earlier output from `dir` so data survives restarts.
export function loadCollectorData(dir: string): CollectorData {
	const unknownList = readJson<UnknownLine[]>(path.join(dir, FILES.unknown), []);
	return {
		areas: Object.fromEntries(readJson<AreaRecord[]>(path.join(dir, FILES.areas), []).map((a) => [a.id, a])),
		events: readJson<CharacterEvent[]>(path.join(dir, FILES.events), []),
		npc: readJson<NpcLine[]>(path.join(dir, FILES.npc), []),
		unknown: Object.fromEntries(unknownList.map((u) => [u.pattern, u])),
	};
}

function writeJsonAtomic(file: string, value: unknown) {
	const tmp = `${file}.tmp`;
	fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n", "utf8");
	fs.renameSync(tmp, file);
}

// The live collector: ingests tail lines and writes the files a few seconds
// after the last change.
export function createCollector(dir: string) {
	let enabled = false;
	let state: ReturnType<typeof createCollectorState> | null = null;
	let timer: ReturnType<typeof setTimeout> | null = null;

	function flush() {
		if (timer) clearTimeout(timer);
		timer = null;
		if (!state) return;
		try {
			fs.mkdirSync(dir, { recursive: true });
			const { areas, events, npc, unknown } = state.data;
			writeJsonAtomic(path.join(dir, FILES.areas), Object.values(areas).sort((a, b) => a.order - b.order));
			writeJsonAtomic(path.join(dir, FILES.events), events);
			writeJsonAtomic(path.join(dir, FILES.npc), npc);
			writeJsonAtomic(path.join(dir, FILES.unknown), Object.values(unknown).sort((a, b) => b.count - a.count));
		} catch (e) {
			console.warn("[collector] write failed:", e);
		}
	}

	return {
		dir,
		isEnabled: () => enabled,
		setEnabled(value: boolean) {
			if (value === enabled) return;
			enabled = value;
			if (enabled) state = createCollectorState(loadCollectorData(dir));
			else {
				flush();
				state = null;
			}
			console.log("[collector]", enabled ? `on → ${dir}` : "off");
		},
		ingest(line: string, parsed: ParsedLine) {
			if (!enabled || !state) return;
			if (state.ingest(line, parsed) && !timer) timer = setTimeout(flush, 5000);
		},
		dispose: flush,
	};
}
