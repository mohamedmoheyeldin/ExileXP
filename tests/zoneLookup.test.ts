import { describe, expect, it } from "vitest";
import { guide } from "../src/data/acts/index.js";
import { buildIndex, normalizeZoneName, pickZoneHit, type ZoneHit } from "../src/lib/zoneLookup.js";
import type { ActGuide } from "../src/types/guide.js";

const zone = (id: string, name: string, taskIds: string[] = [`${id}-t`]) => ({
	id,
	name,
	tasks: taskIds.map((t) => ({ id: t, text: t })),
});

// Two acts with a repeated town name, like Act 3's Ziggurat Encampment.
const sample: ActGuide[] = [
	{ id: "act1", label: "Act I", title: "", zones: [zone("a", "Riverbank"), zone("b", "Traitor's Passage")] },
	{
		id: "act3",
		label: "Act III",
		title: "",
		zones: [zone("c", "Sandswept Marsh"), zone("d", "Ziggurat Encampment"), zone("e", "Jungle Ruins"), zone("f", "Ziggurat Encampment")],
	},
	{ id: "act5", label: "Act V", title: "", zones: [] },
];

describe("normalizeZoneName", () => {
	it("ignores case, spaces and punctuation", () => {
		expect(normalizeZoneName("Traitor's Passage")).toBe(normalizeZoneName("traitors  passage"));
		expect(normalizeZoneName("Jiquani's Machinarium")).toBe("jiquanismachinarium");
	});
});

describe("buildIndex", () => {
	const index = buildIndex(sample);

	it("finds a zone by its display name", () => {
		expect(index.get(normalizeZoneName("Riverbank"))).toEqual([{ actId: "act1", zoneIndex: 0 }]);
		expect(index.get(normalizeZoneName("Traitors Passage"))).toEqual([{ actId: "act1", zoneIndex: 1 }]);
	});

	it("keeps every position of a repeated zone name, in guide order", () => {
		expect(index.get(normalizeZoneName("Ziggurat Encampment"))).toEqual([
			{ actId: "act3", zoneIndex: 1 },
			{ actId: "act3", zoneIndex: 3 },
		]);
	});

	it("has no entry for unknown zones, and copes with empty acts", () => {
		expect(index.get(normalizeZoneName("Bloodreaver Manor Hideout"))).toBeUndefined();
	});

	it("indexes every zone of the real guide", () => {
		const real = buildIndex(guide);
		for (const act of guide) {
			act.zones.forEach((z, zoneIndex) => {
				expect(real.get(normalizeZoneName(z.name))).toContainEqual({ actId: act.id, zoneIndex });
			});
		}
	});
});

describe("pickZoneHit", () => {
	const zig: ZoneHit[] = [
		{ actId: "act3", zoneIndex: 1 },
		{ actId: "act3", zoneIndex: 3 },
	];
	const noneDone = () => false;

	it("returns the only candidate", () => {
		expect(pickZoneHit([{ actId: "act1", zoneIndex: 0 }], { actId: "act3", zoneIndex: 2 }, noneDone)).toEqual({
			actId: "act1",
			zoneIndex: 0,
		});
	});

	it("takes the first visit when the player is before it", () => {
		expect(pickZoneHit(zig, { actId: "act3", zoneIndex: 0 }, noneDone)).toEqual(zig[0]);
	});

	it("skips a finished first visit", () => {
		const firstDone = (h: ZoneHit) => h.zoneIndex === 1;
		expect(pickZoneHit(zig, { actId: "act3", zoneIndex: 0 }, firstDone)).toEqual(zig[1]);
	});

	it("takes the return visit once the player is past the first", () => {
		expect(pickZoneHit(zig, { actId: "act3", zoneIndex: 2 }, noneDone)).toEqual(zig[1]);
	});

	it("falls back to the closest one ahead when all are done", () => {
		expect(pickZoneHit(zig, { actId: "act3", zoneIndex: 0 }, () => true)).toEqual(zig[0]);
	});

	it("falls back to the whole act when the player is past every candidate", () => {
		expect(pickZoneHit(zig, { actId: "act3", zoneIndex: 3 }, noneDone)).toEqual(zig[1]);
		expect(pickZoneHit(zig, { actId: "act3", zoneIndex: 9 }, noneDone)).toEqual(zig[0]);
	});

	it("prefers candidates in the current act", () => {
		const mixed: ZoneHit[] = [
			{ actId: "act1", zoneIndex: 5 },
			{ actId: "act3", zoneIndex: 1 },
		];
		expect(pickZoneHit(mixed, { actId: "act3", zoneIndex: 0 }, noneDone)).toEqual(mixed[1]);
		expect(pickZoneHit(mixed, { actId: "act2", zoneIndex: 0 }, noneDone)).toEqual(mixed[0]);
	});
});
