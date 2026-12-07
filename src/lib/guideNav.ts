import type { ActGuide, ActId, ZoneGuide } from "../types/guide";

// Position in the guide. An act with no zones yet (Act V/VI before they're
// written) is still a valid place to be, at zoneIndex 0.
export type GuidePos = { actId: ActId; zoneIndex: number };

export type Completed = Record<string, boolean>;

export function isZoneComplete(zone: ZoneGuide | undefined, completed: Completed): boolean {
	return !!zone && zone.tasks.length > 0 && zone.tasks.every((t) => completed[t.id]);
}

// First zone with an unticked task, or null when everything is done.
export function findFirstUncompleted(guide: ActGuide[], completed: Completed): GuidePos | null {
	for (const act of guide) {
		for (let i = 0; i < act.zones.length; i++) {
			const z = act.zones[i];
			if (z.tasks.length === 0) continue;
			if (!z.tasks.every((t) => completed[t.id])) return { actId: act.id, zoneIndex: i };
		}
	}
	return null;
}

// Next position, moving into the next act (written or not) at the end of
// one. Null only at the very end of the guide.
export function nextPos(guide: ActGuide[], pos: GuidePos): GuidePos | null {
	const a = guide.findIndex((x) => x.id === pos.actId);
	if (a < 0) return null;
	if (pos.zoneIndex < guide[a].zones.length - 1) return { actId: pos.actId, zoneIndex: pos.zoneIndex + 1 };
	const next = guide[a + 1];
	return next ? { actId: next.id, zoneIndex: 0 } : null;
}

// Previous position, moving to the last zone of the previous act at the
// start of one. Null only at the very start of the guide.
export function prevPos(guide: ActGuide[], pos: GuidePos): GuidePos | null {
	const a = guide.findIndex((x) => x.id === pos.actId);
	if (a < 0) return null;
	if (pos.zoneIndex > 0) return { actId: pos.actId, zoneIndex: pos.zoneIndex - 1 };
	const prev = guide[a - 1];
	return prev ? { actId: prev.id, zoneIndex: Math.max(0, prev.zones.length - 1) } : null;
}

// Every task in a zone before `pos`, in guide order.
function tasksBefore(guide: ActGuide[], pos: GuidePos): string[] {
	const ids: string[] = [];
	for (const act of guide) {
		if (act.id === pos.actId) {
			for (let i = 0; i < pos.zoneIndex && i < act.zones.length; i++) ids.push(...act.zones[i].tasks.map((t) => t.id));
			return ids;
		}
		for (const z of act.zones) ids.push(...z.tasks.map((t) => t.id));
	}
	return ids;
}

export function canCatchUp(guide: ActGuide[], pos: GuidePos, completed: Completed): boolean {
	return tasksBefore(guide, pos).some((id) => !completed[id]);
}

// `completed` with every task before `pos` ticked.
export function catchUpTo(guide: ActGuide[], pos: GuidePos, completed: Completed): Completed {
	const next = { ...completed };
	for (const id of tasksBefore(guide, pos)) next[id] = true;
	return next;
}

// Act order index, for "is this act later than that one".
export function actOrder(guide: ActGuide[], actId: ActId): number {
	return guide.findIndex((a) => a.id === actId);
}
