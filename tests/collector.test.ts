import { describe, expect, it } from "vitest";
import { createCollectorState } from "../electron/collector.js";

const at = (time: string, level: "INFO" | "DEBUG", msg: string) =>
	`2026/12/11 ${time} 1000 abcd1234 [${level} Client 4242] ${msg}`;

const session = [
	"2026/12/10 23:59:00 1 abcd [INFO Client 1] : Old (Monk) is now level 60", // before 1.0: ignored
	at("20:00:00", "DEBUG", "Connecting to instance server at 203.0.113.7:6112"),
	at("20:00:01", "DEBUG", 'Generating level 1 area "G1_1" with seed 1'),
	at("20:00:02", "INFO", "[SCENE] Set Source [Riverbank]"),
	at("20:00:30", "INFO", ": Mira (Monk) is now level 2"),
	at("20:01:00", "INFO", "The Hooded One: Find the encampment."),
	at("20:01:10", "INFO", "#Someone: selling stuff"),
	at("20:02:00", "INFO", ": Mira has been slain."),
	at("20:03:00", "DEBUG", 'Generating level 45 area "G5_1" with seed 9'),
	at("20:03:01", "INFO", "[SCENE] Set Source [Some New Zone]"),
	at("20:04:00", "INFO", "Strange new message 12 from 198.51.100.4"),
	at("20:05:00", "INFO", "Strange new message 345 from 198.51.100.4"),
	at("20:06:00", "DEBUG", 'Generating level 1 area "G1_1" with seed 2'),
	at("20:06:01", "INFO", "[SCENE] Set Source [Riverbank]"),
];

describe("collector", () => {
	const c = createCollectorState();
	for (const line of session) c.ingest(line);
	const { areas, events, npc, unknown } = c.data;

	it("records areas in the order entered, with name, level and visits", () => {
		expect(Object.values(areas).map((a) => [a.id, a.name, a.level, a.visits, a.order, a.mapped])).toEqual([
			["G1_1", "Riverbank", 1, 2, 1, true],
			["G5_1", "Some New Zone", 45, 1, 2, false],
		]);
	});

	it("records level-ups and deaths with the area, and skips pre-1.0 lines", () => {
		expect(events).toEqual([
			{ type: "level-up", at: expect.any(String), name: "Mira", className: "Monk", level: 2, areaId: "G1_1", areaName: "Riverbank" },
			{ type: "death", at: expect.any(String), name: "Mira", areaId: "G1_1", areaName: "Riverbank" },
		]);
	});

	it("keeps NPC speech but never player chat", () => {
		expect(npc.map((n) => n.speaker)).toEqual(["The Hooded One"]);
		expect(JSON.stringify(c.data)).not.toContain("selling stuff");
	});

	it("groups unknown INFO lines by pattern and strips addresses", () => {
		const list = Object.values(unknown);
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({ pattern: "Strange new message # from <ip>", count: 2 });
		expect(JSON.stringify(c.data)).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
	});
});
