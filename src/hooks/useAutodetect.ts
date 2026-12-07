import { useEffect, useRef } from "react";
import type { ActGuide } from "../types/guide";
import type { AreaInfo, GameState } from "../types/overlay";
import type { AppData } from "../state/appData";
import { normalizeZoneName, pickZoneHit, type ZoneHit, type ZoneIndex } from "../lib/zoneLookup";
import { isZoneComplete, type GuidePos } from "../lib/guideNav";
import { addAreaTime, goTo, profileOf, recordActStart, recordDeath, setTasks, slotOf, switchCharacter } from "../state/actions";
import { getData } from "../state/store";

// The guide zone for an area from the log: its display name, the zone its
// area ID maps to (side areas → parent zone), or a zone the user linked it
// to. Null when the guide doesn't cover the area.
export function resolveArea(area: AreaInfo, index: ZoneIndex, learned: Record<string, string>): ZoneHit[] | null {
	const names = [area.name, area.mappedName, area.id ? learned[area.id] : null];
	for (const name of names) {
		if (!name) continue;
		const hits = index.get(normalizeZoneName(name));
		if (hits?.length) return hits;
	}
	return null;
}

// Follows the game: moves the guide to the zone the player is in, follows
// the character the log reports, and keeps the run timer and death count.
export function useAutodetect(game: GameState, guide: ActGuide[], index: ZoneIndex, data: AppData, pos: GuidePos) {
	const { autodetect, autocompleteOnLeave, followCharacter } = data.settings;

	// Latest values for the effects below, which only re-run on game events.
	const latest = useRef({ guide, index, data, pos, autodetect, autocompleteOnLeave });
	useEffect(() => {
		latest.current = { guide, index, data, pos, autodetect, autocompleteOnLeave };
	});

	// ── Character ────────────────────────────────────────────────────────
	const ch = game.character;
	useEffect(() => {
		if (!ch || !followCharacter) return;
		switchCharacter(ch.name, { className: ch.className, level: ch.level, fromLog: true });
	}, [ch?.name, ch?.className, ch?.level, followCharacter]); // eslint-disable-line react-hooks/exhaustive-deps

	// ── Area changes ─────────────────────────────────────────────────────
	const area = game.area;
	const prevArea = useRef<AreaInfo | null>(null);
	const areaKey = area ? `${area.since}|${area.name ?? ""}|${area.mappedName ?? ""}` : null;

	useEffect(() => {
		const prev = prevArea.current;
		prevArea.current = area;
		const changed = prev !== null && prev.since !== area?.since;
		// Time spent in the area just left.
		if (prev && changed) addAreaTime(Date.now() - prev.since);
		// A change seen while running, not the startup state.
		const live = changed;

		const { guide, index, data, pos, autodetect, autocompleteOnLeave } = latest.current;
		if (!area || !autodetect) return;
		const hits = resolveArea(area, index, data.learnedZones);
		if (!hits) return; // off the guide: App shows the live zone card

		const slot = slotOf(data, profileOf(data));
		const hit = pickZoneHit(hits, pos, (h) => isZoneComplete(guide.find((a) => a.id === h.actId)?.zones[h.zoneIndex], slot.completed));
		const moved = hit.actId !== pos.actId || hit.zoneIndex !== pos.zoneIndex;
		if (!moved) return;
		if (autocompleteOnLeave) {
			const left = guide.find((a) => a.id === pos.actId)?.zones[pos.zoneIndex];
			if (left?.tasks.length) setTasks(left.tasks.map((t) => t.id), true);
		}
		goTo(hit);
		if (live && hit.actId !== pos.actId) {
			const run = getData().runs[getData().activeCharacter];
			recordActStart(hit.actId, run?.elapsedMs ?? 0);
		}
	}, [areaKey]); // eslint-disable-line react-hooks/exhaustive-deps

	// ── Deaths ───────────────────────────────────────────────────────────
	useEffect(() => window.overlay?.onDeath(() => recordDeath(latest.current.pos.actId)), []);
}
