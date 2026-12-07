import { describe, expect, it } from "vitest";
import { parseEpicManifest, parseGameConfig, parseLibraryFolders, pickClientLog } from "../electron/gameLocate.js";

const VDF = `"libraryfolders"
{
	"0"
	{
		"path"		"C:\\\\Program Files (x86)\\\\Steam"
		"apps"
		{
			"228980"		"123"
		}
	}
	"1"
	{
		"path"		"D:\\\\SteamLibrary"
		"apps"
		{
			"2694490"		"154619927926"
		}
	}
}
`;

describe("parseLibraryFolders", () => {
	it("lists every library, the one holding PoE2 first", () => {
		expect(parseLibraryFolders(VDF)).toEqual(["D:\\SteamLibrary", "C:\\Program Files (x86)\\Steam"]);
	});

	it("returns nothing for an empty file", () => {
		expect(parseLibraryFolders("")).toEqual([]);
	});
});

describe("parseEpicManifest", () => {
	it("returns the install folder of PoE2 only", () => {
		expect(parseEpicManifest(JSON.stringify({ DisplayName: "Path of Exile 2", InstallLocation: "E:\\Epic\\PoE2" }))).toBe(
			"E:\\Epic\\PoE2",
		);
		expect(parseEpicManifest(JSON.stringify({ DisplayName: "Fortnite", InstallLocation: "E:\\Fortnite" }))).toBeNull();
		expect(parseEpicManifest("not json")).toBeNull();
	});
});

describe("pickClientLog", () => {
	it("picks the most recently written log", () => {
		expect(
			pickClientLog([
				{ path: "Client.txt", mtimeMs: 100 },
				{ path: "LatestClient.txt", mtimeMs: 200 },
			]),
		).toBe("LatestClient.txt");
		expect(pickClientLog([])).toBeNull();
	});
});

describe("parseGameConfig", () => {
	it("reads resolution, window mode and language", () => {
		const ini = "[DISPLAY]\nresolution_width=3440\nresolution_height=1440\nfullscreen=false\nborderless_windowed_fullscreen=true\n[LANGUAGE]\nlanguage=de\n";
		expect(parseGameConfig(ini)).toEqual({ language: "de", resolution: "3440×1440", windowMode: "borderless" });
		expect(parseGameConfig("")).toEqual({ language: null, resolution: null, windowMode: null });
	});
});
