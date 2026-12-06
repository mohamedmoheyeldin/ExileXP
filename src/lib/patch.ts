// Guide content is written for one game patch ("0.5"). The game reports its
// full version in Client.txt ("0.5.5h"). A guide matches the game when the
// major.minor parts agree: hotfixes (0.5.5h) don't change the campaign,
// a new patch (1.0) can.

export function patchOf(version: string): string | null {
	const m = version.trim().match(/^v?(\d+)\.(\d+)/);
	return m ? `${Number(m[1])}.${Number(m[2])}` : null;
}

// True only when both versions are known and their patches differ.
// An unknown game version never warns: there's nothing to compare against.
export function isPatchMismatch(guidePatch: string, gameVersion: string | null): boolean {
	if (!gameVersion) return false;
	const guide = patchOf(guidePatch);
	const game = patchOf(gameVersion);
	if (!guide || !game) return false;
	return guide !== game;
}
