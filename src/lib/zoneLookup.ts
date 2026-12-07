import type { ActGuide, ActId } from "../types/guide";

// Zone names are compared lower-case with everything but letters and digits
// removed, so "Traitor's Passage" matches "Traitors Passage".
export const normalizeZoneName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export type ZoneHit = { actId: ActId; zoneIndex: number };
export type ZoneIndex = Map<string, ZoneHit[]>;

// Returns every (act, zoneIndex) pair whose zone name normalises to the
// same key. Some campaigns have a town zone that's entered twice (e.g.,
// Act 3 Ziggurat Encampment as the initial town AND again as a return
// visit; Infested Barrens similarly), so a single zone name can resolve
// to multiple positions; pickZoneHit chooses between them.
export function buildIndex(guide: ActGuide[]): ZoneIndex {
	const index = new Map<string, ZoneHit[]>();
	for (const act of guide) {
		act.zones.forEach((zone, zoneIndex) => {
			const key = normalizeZoneName(zone.name);
			if (!key) return;
			const existing = index.get(key);
			if (existing) existing.push({ actId: act.id, zoneIndex });
			else index.set(key, [{ actId: act.id, zoneIndex }]);
		});
	}
	return index;
}

// Picks which of several same-named zones the player just entered (e.g.
// Act 3's Ziggurat Encampment: initial town and return visit). Prefers a
// candidate in the current act at or after the current zone, and among
// those the first that isn't fully done; if all are done, the closest one
// ahead. Candidates in other acts are used only when none is in this act.
export function pickZoneHit(
	candidates: ZoneHit[],
	current: ZoneHit,
	isZoneDone: (hit: ZoneHit) => boolean,
): ZoneHit {
	if (candidates.length <= 1) return candidates[0];
	const sameAct = candidates.filter((c) => c.actId === current.actId);
	const pool = sameAct.length > 0 ? sameAct : candidates;
	const ahead = pool.filter((c) => c.zoneIndex >= current.zoneIndex);
	const search = ahead.length > 0 ? ahead : pool;
	return search.find((c) => !isZoneDone(c)) ?? search[0];
}
