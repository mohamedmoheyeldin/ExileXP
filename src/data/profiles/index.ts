import type { ProfileContent, ProfileGems, ProfileId } from "../../types/guide";
import { baseClassOf, type BaseClass } from "../classes";
import { monkContent } from "./monk";
import { monkGems } from "./monk-gems";

export type ProfileEntry = {
	id: ProfileId;
	label: string;
	content: ProfileContent | null;
	gems?: ProfileGems; // NEW — per-act gem data for this profile
	// Game patch the profile's content was written for ("0.5"). The overlay
	// warns when the running game is on a different patch (see lib/patch.ts).
	patch: string;
	// Classes the profile is written for. A character of one of these
	// classes gets this profile automatically; every other class uses the
	// base route.
	classes: BaseClass[];
};

/**
 * Profile registry — add new class profiles here.
 * `content: null` means "use base acts/*.ts directly": the base route,
 * which works for every class. A class profile only overrides the zones it
 * covers; the rest fall back to the base route (lib/profile.ts).
 */
export const BASE_PROFILE: ProfileId = "standard";

export const profiles: ProfileEntry[] = [
	{ id: "standard", label: "Base route", content: null, patch: "0.5", classes: [] },
	{ id: "monk", label: "Monk", content: monkContent, gems: monkGems, patch: "0.5", classes: ["Monk"] },
];

export const profileMap: Record<ProfileId, ProfileEntry> = Object.fromEntries(
	profiles.map((p) => [p.id, p])
) as Record<ProfileId, ProfileEntry>;

// Profile for a class or ascendancy name from the log: the first profile
// written for that base class, otherwise the base route.
export function profileForClass(className: string | undefined): ProfileId {
	const base = className ? baseClassOf(className) : null;
	return (base && profiles.find((p) => p.classes.includes(base))?.id) || BASE_PROFILE;
}
