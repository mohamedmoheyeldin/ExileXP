import { useState } from "react";
import type { AreaInfo } from "../types/overlay";
import { compareToArea, LEVEL_STATUS_TEXT } from "../lib/levels";
import { useNow } from "../hooks/useNow";
import { formatDuration } from "../lib/time";

type Props = {
	area: AreaInfo;
	playerLevel: number | null;
	note: string;
	onNoteChange: (text: string) => void;
	// Shown when the player is in a zone the guide doesn't cover and the
	// guide below can still be browsed.
	onShowGuide?: () => void;
	// Unknown area ID that can be linked to a guide zone.
	canLink: boolean;
};

// Card for any zone without guide content: what the log knows about it
// (name, area level, your level against it, time spent) and a personal
// note. Used for unwritten acts, hideouts and the endgame.
export default function LiveZoneCard({ area, playerLevel, note, onNoteChange, onShowGuide, canLink }: Props) {
	const now = useNow(true);
	const [editing, setEditing] = useState(false);
	const status = playerLevel !== null && area.level !== null ? compareToArea(playerLevel, area.level) : null;
	const name = area.name ?? area.id ?? "Unknown area";

	return (
		<section className="zoneCard liveZone">
			<header className="zoneHeader">
				<div className="zoneHeaderLeft">
					<h2 className="zoneName">{name}</h2>
					<div className="zoneBadges">
						{area.level !== null && <span className="zoneBadge">Area level {area.level}</span>}
						{playerLevel !== null && (
							<span className={`zoneBadge levelBadge levelBadge--${status ?? "ok"}`} title={status ? LEVEL_STATUS_TEXT[status] : undefined}>
								You: {playerLevel}
							</span>
						)}
						<span className="zoneBadge zoneBadge--time" title="Time in this zone">
							{formatDuration(now - area.since)}
						</span>
					</div>
				</div>
				{onShowGuide && (
					<button className="liveZone__guideBtn" onClick={(e) => { e.currentTarget.blur(); onShowGuide(); }} title="Browse the written guide">
						Guide ›
					</button>
				)}
			</header>

			<div className="liveZone__body">
				<p className="liveZone__empty">No guide for this zone yet.</p>
				{status && status !== "ok" && (
					<p className={`liveZone__level levelText--${status}`}>
						{status === "over"
							? "You're well above this area's level: experience is reduced."
							: status === "far-under"
								? "This area is well above your level: take care."
								: "You're a little under this area's level."}
					</p>
				)}
				{canLink && (
					<p className="liveZone__hint">
						Part of a guide zone? Click that zone in the strip to link <code>{area.id}</code> to it.
					</p>
				)}
				{editing ? (
					<textarea
						className="settingsTextarea liveZone__note"
						autoFocus
						rows={3}
						placeholder="Your note for this zone…"
						defaultValue={note}
						onBlur={(e) => {
							onNoteChange(e.target.value);
							setEditing(false);
						}}
					/>
				) : note ? (
					<button className="liveZone__noteText" onClick={() => setEditing(true)} title="Edit note">
						{note}
					</button>
				) : (
					<button className="settingsLinkBtn" onClick={() => setEditing(true)}>
						+ Add a note for this zone
					</button>
				)}
			</div>
		</section>
	);
}
