import { useEffect, useState } from "react";
import type { HotkeyStatus, UpdateStatus } from "../types/overlay";
import { displayAccelerator } from "../lib/hotkeys";

type Props = {
	patchWarning: { guidePatch: string; gameVersion: string } | null;
	onDismissPatch: () => void;
};

function Banner({ title, hint, onClose, action }: { title: React.ReactNode; hint?: React.ReactNode; onClose: () => void; action?: React.ReactNode }) {
	return (
		<div className="learnBanner" data-always-interactive="true">
			<div className="learnBanner__body">
				<div className="learnBanner__title">{title}</div>
				{hint && <div className="learnBanner__hint">{hint}</div>}
			</div>
			{action}
			<button className="learnBanner__close" onClick={(e) => { e.currentTarget.blur(); onClose(); }} title="Dismiss">
				✕
			</button>
		</div>
	);
}

// Notices above the guide: patch mismatch, a ready update, hotkeys that
// couldn't be registered.
export default function Banners({ patchWarning, onDismissPatch }: Props) {
	const [update, setUpdate] = useState<UpdateStatus>({ state: "none" });
	const [updateDismissed, setUpdateDismissed] = useState(false);
	const [hotkeys, setHotkeys] = useState<HotkeyStatus | null>(null);
	const [hotkeysDismissed, setHotkeysDismissed] = useState(false);

	useEffect(() => {
		window.overlay?.getUpdateStatus().then((s) => s && setUpdate(s));
		window.overlay?.getHotkeyStatus().then(setHotkeys);
		return window.overlay?.onUpdateStatus(setUpdate);
	}, []);

	const failed = hotkeys ? Object.values(hotkeys).filter((h) => !h.ok) : [];

	return (
		<>
			{patchWarning && (
				<Banner
					title={
						<>
							Guide is for patch {patchWarning.guidePatch}, game is <strong>{patchWarning.gameVersion}</strong>
						</>
					}
					hint="Routes, levels and rewards may be out of date until the guide is updated."
					onClose={onDismissPatch}
				/>
			)}
			{!updateDismissed && (update.state === "ready" || update.state === "available") && (
				<Banner
					title={`ExileXP ${update.version} is available`}
					onClose={() => setUpdateDismissed(true)}
					action={
						update.state === "ready" ? (
							<button className="settingsActionBtn" onClick={() => window.overlay?.installUpdate()}>
								Restart
							</button>
						) : (
							<a className="settingsLink" href={update.url} target="_blank" rel="noopener noreferrer">
								Download
							</a>
						)
					}
				/>
			)}
			{!hotkeysDismissed && failed.length > 0 && (
				<Banner
					title={`Shortcut ${failed.map((f) => displayAccelerator(f.accelerator)).join(", ")} didn't work`}
					hint="Another program may be using it. Pick a different one in Settings → Hotkeys."
					onClose={() => setHotkeysDismissed(true)}
				/>
			)}
		</>
	);
}
