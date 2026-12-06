import { describe, expect, it } from "vitest";
import { guide as baseGuide } from "../src/data/acts/index.js";
import { profiles } from "../src/data/profiles/index.js";
import { getMergedGuide } from "../src/lib/profile.js";

const baseZoneIds = new Set(baseGuide.flatMap((act) => act.zones.map((z) => z.id)));

// Profile overrides are keyed by zone ID, so a repeated ID would apply one
// override to two zones (e.g. both visits to Ziggurat Encampment).
describe("base guide", () => {
	it("has unique zone IDs", () => {
		const ids = baseGuide.flatMap((act) => act.zones.map((z) => z.id));
		expect(ids.filter((z, i) => ids.indexOf(z) !== i)).toEqual([]);
	});
});

describe("getMergedGuide", () => {
	it("returns the base guide unchanged for a profile without content", () => {
		expect(getMergedGuide("standard")).toBe(getMergedGuide("standard")); // memoised
		expect(getMergedGuide("standard")).toEqual(baseGuide);
	});

	const monk = profiles.find((p) => p.id === "monk")!;
	const merged = getMergedGuide("monk");
	const mergedZones = merged.flatMap((act) => act.zones);
	const baseZones = baseGuide.flatMap((act) => act.zones);

	it("keeps every act and zone in the same order", () => {
		expect(merged.map((a) => a.id)).toEqual(baseGuide.map((a) => a.id));
		expect(mergedZones.map((z) => z.id)).toEqual(baseZones.map((z) => z.id));
		expect(mergedZones.map((z) => z.name)).toEqual(baseZones.map((z) => z.name));
	});

	it("replaces tasks and notes only where the profile overrides them", () => {
		const content = monk.content!;
		baseZones.forEach((base, i) => {
			const out = mergedZones[i];
			const override = content[base.id];
			expect(out.tasks).toBe(override?.tasks ?? base.tasks);
			expect(out.notes).toBe(override?.notes ?? base.notes);
			expect(out.level).toBe(base.level);
		});
	});

	it("leaves zones the profile doesn't cover untouched", () => {
		const covered = new Set(Object.keys(monk.content!));
		const uncovered = baseZones.filter((z) => !covered.has(z.id));
		expect(uncovered.length).toBeGreaterThan(0);
		for (const z of uncovered) expect(mergedZones.find((m) => m.id === z.id)).toBe(z);
	});

	it("does not change the base guide", () => {
		expect(baseGuide.flatMap((a) => a.zones)).toEqual(baseZones);
	});
});

// Data checks for every profile: catch typos that would silently drop an
// override or break progress tracking.
describe.each(profiles.map((p) => [p.id, p] as const))("profile %s", (id, profile) => {
	it("only overrides zones that exist in the base guide", () => {
		const unknown = Object.keys(profile.content ?? {}).filter((zoneId) => !baseZoneIds.has(zoneId));
		expect(unknown).toEqual([]);
	});

	// Progress is saved by task ID, so IDs must be unique across the guide.
	it("has unique task IDs across the whole guide", () => {
		const ids = getMergedGuide(id).flatMap((act) => act.zones.flatMap((z) => z.tasks.map((t) => t.id)));
		const dupes = ids.filter((t, i) => ids.indexOf(t) !== i);
		expect(dupes).toEqual([]);
	});

	it("names the patch it was written for", () => {
		expect(profile.patch).toMatch(/^\d+\.\d+$/);
	});
});
