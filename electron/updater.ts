import { app, net, type BrowserWindow } from "electron";
import electronUpdater from "electron-updater";

// Updates from GitHub Releases (build.publish in package.json).
//
// The installer build (NSIS) updates itself: electron-updater downloads the
// new version in the background and installs it when the user clicks
// "Restart to update" or quits. The portable exe can't replace itself, so
// it only checks the latest release and offers a download link.

const OWNER = "mohamedmoheyeldin";
const REPO = "ExileXP";

export type UpdateStatus =
	| { state: "none" }
	| { state: "available"; version: string; url: string; canInstall: false } // portable: download by hand
	| { state: "downloading"; version: string }
	| { state: "ready"; version: string; canInstall: true }
	| { state: "error"; message: string };

// "0.2.0" > "0.1.12"? Ignores pre-release suffixes.
export function isNewer(latest: string, current: string): boolean {
	const parts = (v: string) => v.replace(/^v/, "").split(/[-+]/)[0].split(".").map((n) => Number(n) || 0);
	const a = parts(latest);
	const b = parts(current);
	for (let i = 0; i < Math.max(a.length, b.length); i++) {
		if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
	}
	return false;
}

export function createUpdater(getWindow: () => BrowserWindow | null) {
	const portable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
	let status: UpdateStatus = { state: "none" };

	function publish(next: UpdateStatus) {
		status = next;
		getWindow()?.webContents.send("overlay:update-status", status);
	}

	const { autoUpdater } = electronUpdater;
	const useAutoUpdater = app.isPackaged && !portable;
	if (useAutoUpdater) {
		autoUpdater.autoDownload = true;
		autoUpdater.autoInstallOnAppQuit = true;
		autoUpdater.on("update-available", (info) => publish({ state: "downloading", version: info.version }));
		autoUpdater.on("update-downloaded", (info) => publish({ state: "ready", version: info.version, canInstall: true }));
		autoUpdater.on("error", (e) => {
			console.warn("[updater]", e);
			publish({ state: "error", message: e?.message ?? String(e) });
		});
	}

	// Portable and dev: ask GitHub for the latest release.
	async function checkGitHub(): Promise<UpdateStatus> {
		const res = await net.fetch(`https://api.github.com/repos/${OWNER}/${REPO}/releases/latest`, {
			headers: { Accept: "application/vnd.github+json", "User-Agent": "ExileXP-update-check" },
		});
		if (!res.ok) return { state: "none" };
		const rel = (await res.json()) as { tag_name?: string; html_url?: string; draft?: boolean; prerelease?: boolean };
		if (!rel.tag_name || rel.draft || rel.prerelease) return { state: "none" };
		return isNewer(rel.tag_name, app.getVersion())
			? { state: "available", version: rel.tag_name.replace(/^v/, ""), url: rel.html_url ?? `https://github.com/${OWNER}/${REPO}/releases/latest`, canInstall: false }
			: { state: "none" };
	}

	return {
		getStatus: () => status,
		async check(): Promise<UpdateStatus> {
			try {
				if (useAutoUpdater) {
					await autoUpdater.checkForUpdates();
					return status;
				}
				if (!app.isPackaged) return status; // dev: don't nag
				publish(await checkGitHub());
			} catch (e) {
				console.warn("[updater] check failed:", e);
			}
			return status;
		},
		install() {
			if (useAutoUpdater && status.state === "ready") autoUpdater.quitAndInstall();
		},
	};
}
