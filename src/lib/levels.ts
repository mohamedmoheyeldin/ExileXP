// Level comparisons for the level tracker: the player's level against a
// zone's target level ("33" or "54-55") or the area level from the log.

export type LevelStatus = "ok" | "under" | "far-under" | "over";

// Parses "33", "5-6" or "5–6" into [min, max]; null if it isn't a level.
export function parseLevelRange(level: string | undefined): [number, number] | null {
	if (!level) return null;
	const m = level.match(/(\d+)\s*(?:[-–]\s*(\d+))?/);
	if (!m) return null;
	const min = Number(m[1]);
	return [min, m[2] ? Number(m[2]) : min];
}

// Against the guide's target range: green inside it or up to 2 levels
// over, amber up to 2 under, red further under. "over" past that.
export function compareToTarget(playerLevel: number, target: string | undefined): LevelStatus | null {
	const range = parseLevelRange(target);
	if (!range) return null;
	const [min, max] = range;
	if (playerLevel < min - 2) return "far-under";
	if (playerLevel < min) return "under";
	if (playerLevel > max + 2) return "over";
	return "ok";
}

// Against the area level. PoE2 cuts experience once the character is more
// than a few levels above the area ("safe zone" 3 + level/16), and an area
// far above the character is dangerous.
export function compareToArea(playerLevel: number, areaLevel: number): LevelStatus {
	const safe = 3 + Math.floor(playerLevel / 16);
	const diff = playerLevel - areaLevel;
	if (diff > safe) return "over";
	if (diff < -safe) return "far-under";
	if (diff < -2) return "under";
	return "ok";
}

export const LEVEL_STATUS_TEXT: Record<LevelStatus, string> = {
	ok: "on level",
	under: "a bit under",
	"far-under": "under-levelled",
	over: "over-levelled: less experience",
};
