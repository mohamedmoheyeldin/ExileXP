// Pure Client.txt line parsing, shared by the live tail (clientLogTail.ts)
// and the tests. No fs or Electron imports here, so it runs anywhere.

// Loosened — matches "You have entered X." anywhere on a line, not just at
// end-of-string (PoE2 0.5 lines sometimes have trailing whitespace, BOMs, or
// embedded control sequences that broke the previous `\.$` anchor).
export const ZONE_RE = /You have entered ([^.\r\n]+?)\./;
export const GEN_RE = /Generating level \d+ area "([^"]+)"/;
// PoE2 also writes `[SCENE] Set Source [<Display Name>]` on every transition.
// This is the cleanest live signal: scene name is the in-game display name
// directly, with no internal-ID lookup needed. Values "(null)" and
// "(unknown)" are between-scenes / character-select markers — we hide on
// those rather than trying to switch the zone.
export const SCENE_RE = /\[SCENE\] Set Source \[(.+?)\]/;
export const SCENE_BLANK = new Set(["(null)", "(unknown)"]);
// Written once per game start, e.g.
// `[HTTP2] User agent: PoE poe2_production/tags/0.5.5h Windows x64`.
// The tag is the game version; the renderer compares it with each
// profile's patch.
export const VERSION_RE = /User agent: PoE \S*?\/tags\/v?(\d+\.\d+[\w.]*)/;

// PoE2 internal area IDs → display names.
// Sourced from poe2db.tw (campaign WorldAreas pages) — every entry below
// was extracted from poe2db's "Id: <id>" field on the matching area page.
// Display names match the zone.name strings in src/data/acts/*.ts exactly
// so the renderer's zoneLookup index hits cleanly.
//
// Side-zones the campaign-guide doesn't track on their own (Mud Burrow,
// Root Hollow, Mausoleum of the Praetor, Tomb of the Consort, ...) map
// to their PARENT campaign zone so the overlay stays put when the player
// ducks into a side area. The runtime learned map in the renderer
// overrides anything here.
export const INTERNAL_TO_DISPLAY: Record<string, string> = {
	// ── Act 1 ────────────────────────────────────────────────────────────
	G1_town: "Clearfell Encampment",
	G1_1: "Riverbank",
	G1_2: "Clearfell",
	G1_3: "Clearfell",                  // Mud Burrow — side zone of Clearfell
	G1_4: "The Grelwood",
	G1_5: "The Red Vale",
	G1_6: "Grim Tangle",
	G1_7: "Cemetery of the Eternals",
	G1_8: "Cemetery of the Eternals",   // Mausoleum of the Praetor — sub-area
	G1_9: "Cemetery of the Eternals",   // Tomb of the Consort — sub-area
	G1_10: "The Grelwood",              // Root Hollow — Brambleghast side zone
	G1_11: "Hunting Grounds",
	G1_12: "Freythorn",
	G1_13_1: "Ogham Farmlands",
	G1_13_2: "Ogham Village",
	G1_14: "Manor Ramparts",
	G1_15: "Ogham Manor",
	// ── Act 2 ────────────────────────────────────────────────────────────
	G2_town: "The Ardura Caravan",
	G2_1: "Vastiri Outskirts",
	G2_2: "Traitor's Passage",
	G2_3: "The Halani Gates",
	G2_4_1: "Keth",
	G2_4_2: "The Lost City",
	G2_4_3: "Buried Shrines",
	G2_5_1: "Mastodon Badlands",
	G2_5_2: "The Bone Pits",
	G2_6: "Valley of the Titans",
	G2_7: "The Titan Grotto",
	G2_8: "Deshar",
	G2_9_1: "Path of Mourning",
	G2_9_2: "The Spires of Deshar",
	G2_10_1: "Mawdun Quarry",
	G2_10_2: "Mawdun Mine",
	G2_11: "The Dreadnought",            // The Dreadnought's Wake — preamble
	G2_12_1: "The Dreadnought",
	G2_12_2: "The Dreadnought",          // Dreadnought Vanguard (legacy 0.4 area)
	G2_13: "Trial of Sekhemas",
	// ── Act 3 ────────────────────────────────────────────────────────────
	G3_town: "Ziggurat Encampment",
	G3_1: "Sandswept Marsh",
	G3_2_1: "Infested Barrens",
	G3_2_2: "The Matlan Waterways",
	G3_3: "Jungle Ruins",
	G3_4: "The Venom Crypts",
	G3_5: "Chimeral Wetlands",
	G3_6_1: "Jiquani's Machinarium",
	G3_6_2: "Jiquani's Sanctum",
	G3_7: "Azak Bog",
	G3_8: "The Drowned City",
	G3_9: "The Molten Vault",
	G3_10_Airlock: "Trial of Chaos",
	G3_11: "Apex of Filth",
	G3_12: "Temple of Kopec",
	G3_14: "Utzaal",
	G3_16: "Aggorat",
	G3_17: "The Black Chambers",
	// ── Act 4 ────────────────────────────────────────────────────────────
	G4_town: "Kingsmarch",
	G4_1_1: "Isle of Kin",
	G4_1_2: "Volcanic Warrens",
	G4_2_1: "Kedge Bay",
	G4_2_2: "Journey's End",
	G4_3_1: "Whakapanu Island",
	G4_3_2: "Singing Caverns",
	G4_4_1: "Eye of Hinekora",
	G4_4_2: "Halls of the Dead",
	G4_4_3: "Trial of the Ancestors",
	G4_5_1: "Abandoned Prison",
	G4_5_2: "Solitary Confinement",
	G4_7: "Shrike Island",
	G4_8a: "Arastas",
	G4_10: "The Excavation",
	G4_11_1a: "Ngakanu",
};

export type ParsedLine =
	| { kind: "version"; version: string }
	| { kind: "scene"; name: string }
	| { kind: "scene-cleared"; marker: string }
	| { kind: "zone"; name: string } // "You have entered X."
	| { kind: "internal"; id: string; mapped: string | null } // "Generating level N area ..."
	| { kind: "unmatched"; line: string }
	| { kind: "blank" };

// Classifies one Client.txt line. Patterns are checked in priority order:
// version, SCENE, "You have entered", "Generating level".
export function parseLine(line: string): ParsedLine {
	const vm = line.match(VERSION_RE);
	if (vm) return { kind: "version", version: vm[1] };

	const sm = line.match(SCENE_RE);
	if (sm) {
		const scene = sm[1].trim();
		return SCENE_BLANK.has(scene) ? { kind: "scene-cleared", marker: scene } : { kind: "scene", name: scene };
	}

	const zm = line.match(ZONE_RE);
	if (zm) return { kind: "zone", name: zm[1].trim() };

	const gm = line.match(GEN_RE);
	if (gm) {
		const id = gm[1].trim();
		return { kind: "internal", id, mapped: INTERNAL_TO_DISPLAY[id] ?? null };
	}

	return line.trim() ? { kind: "unmatched", line } : { kind: "blank" };
}

export type CatchUp =
	| { kind: "scene"; name: string }
	| { kind: "scene-cleared"; marker: string }
	| { kind: "zone"; name: string }
	| { kind: "internal"; id: string; mapped: string | null }
	| null;

// Startup catch-up over the tail of the log: walks backwards and returns the
// most recent state. A SCENE line (named or blank) or a "You have entered"
// line wins outright — a blank SCENE means the player is at character
// select, so the overlay should stay hidden rather than fall back to an
// older zone. Only when neither appears does the most recent "Generating
// level" internal ID count.
export function findCatchUp(lines: string[]): CatchUp {
	let recentInternal: { id: string; mapped: string | null } | null = null;
	for (let i = lines.length - 1; i >= 0; i--) {
		const p = parseLine(lines[i]);
		if (p.kind === "scene" || p.kind === "scene-cleared" || p.kind === "zone") return p;
		if (p.kind === "internal" && !recentInternal) recentInternal = { id: p.id, mapped: p.mapped };
	}
	return recentInternal ? { kind: "internal", ...recentInternal } : null;
}

// Most recent game version in the given lines, or null.
export function findLastGameVersion(lines: string[]): string | null {
	for (let i = lines.length - 1; i >= 0; i--) {
		const m = lines[i].match(VERSION_RE);
		if (m) return m[1];
	}
	return null;
}
