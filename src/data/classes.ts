// PoE2 base classes and their ascendancies. A level-up line names the
// ascendancy once the character has one ("Mira (Invoker) is now level 40"),
// so this maps it back to the base class for picking a profile.
//
// Shadow and Duelist arrive with 1.0; add their ascendancies once known.

export const BASE_CLASSES = [
	"Warrior",
	"Ranger",
	"Huntress",
	"Mercenary",
	"Witch",
	"Sorceress",
	"Monk",
	"Druid",
	"Shadow",
	"Duelist",
] as const;

export type BaseClass = (typeof BASE_CLASSES)[number];

const ASCENDANCY_TO_CLASS: Record<string, BaseClass> = {
	Titan: "Warrior",
	Warbringer: "Warrior",
	"Smith of Kitava": "Warrior",
	Deadeye: "Ranger",
	Pathfinder: "Ranger",
	Amazon: "Huntress",
	Ritualist: "Huntress",
	Witchhunter: "Mercenary",
	"Gemling Legionnaire": "Mercenary",
	Tactician: "Mercenary",
	Infernalist: "Witch",
	"Blood Mage": "Witch",
	Lich: "Witch",
	Stormweaver: "Sorceress",
	Chronomancer: "Sorceress",
	"Disciple of Varashta": "Sorceress",
	Invoker: "Monk",
	"Acolyte of Chayula": "Monk",
	Oracle: "Druid",
	Shaman: "Druid",
};

// Base class for a class or ascendancy name from the log, or null when it's
// not known yet (a new 1.0 ascendancy).
export function baseClassOf(name: string): BaseClass | null {
	const trimmed = name.trim();
	const base = BASE_CLASSES.find((c) => c.toLowerCase() === trimmed.toLowerCase());
	return base ?? ASCENDANCY_TO_CLASS[trimmed] ?? null;
}
