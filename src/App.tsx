import { useMemo, useRef, useState } from "react";
import "./App.css";
import { getMergedGuide } from "./lib/profile";
import { isPatchMismatch } from "./lib/patch";
import { buildIndex } from "./lib/zoneLookup";
import { canCatchUp, isZoneComplete, nextPos, prevPos, type GuidePos } from "./lib/guideNav";
import { profileMap } from "./data/profiles";
import { useAppData, update } from "./state/store";
import { catchUp, goTo, learnZone, profileOf, selectAct, setTasks, setZoneNote, slotOf, toggleTask, zoneNoteOf } from "./state/actions";
import { useGameState } from "./hooks/useGameState";
import { useOverlayWindow } from "./hooks/useOverlayWindow";
import { useMainSync } from "./hooks/useMainSync";
import { resolveArea, useAutodetect } from "./hooks/useAutodetect";
import { displayAccelerator } from "./lib/hotkeys";
import OverlayHeader from "./components/OverlayHeader";
import SettingsPanel from "./components/SettingsPanel";
import ActTabs from "./components/ActTabs";
import ProgressStrip from "./components/ProgressStrip";
import ZoneCard from "./components/ZoneCard";
import ZoneNav from "./components/ZoneNav";
import GemsPanel from "./components/GemsPanel";
import LiveZoneCard from "./components/LiveZoneCard";
import RunBar from "./components/RunBar";
import Banners from "./components/Banners";

function App() {
	const data = useAppData();
	const game = useGameState();
	const appRef = useRef<HTMLDivElement>(null);
	const { clickThrough, toggleClickThrough } = useOverlayWindow(appRef);
	const { isDev } = useMainSync(data.settings);

	// ── Guide and position ───────────────────────────────────────────────
	const profile = profileOf(data);
	const guide = useMemo(() => getMergedGuide(profile), [profile]);
	const zoneIndex = useMemo(() => buildIndex(guide), [guide]);
	const slot = slotOf(data, profile);
	const activeAct = guide.find((a) => a.id === data.settings.activeAct) ?? guide[0];
	const activeZoneIndex = Math.min(slot.zoneByAct[activeAct.id] ?? 0, Math.max(0, activeAct.zones.length - 1));
	const activeZone = activeAct.zones[activeZoneIndex];
	const pos: GuidePos = { actId: activeAct.id, zoneIndex: activeZoneIndex };
	const completed = slot.completed;

	useAutodetect(game, guide, zoneIndex, data, pos);

	// ── UI state ─────────────────────────────────────────────────────────
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [gemsOpen, setGemsOpen] = useState(false);
	// Area the user chose to leave the live zone card for (to browse the guide).
	const [guideViewFor, setGuideViewFor] = useState<number | null>(null);

	// The player is in a zone the guide doesn't cover: show what the log
	// knows about it instead of an unrelated guide zone.
	const area = game.area;
	const offGuide = area && data.settings.autodetect && !resolveArea(area, zoneIndex, data.learnedZones) ? area : null;
	const showLive = offGuide !== null && guideViewFor !== offGuide.since;
	const playerLevel = game.character && game.character.name === data.activeCharacter ? game.character.level : (data.characters[data.activeCharacter]?.level ?? null);

	// ── Navigation ───────────────────────────────────────────────────────
	const next = nextPos(guide, pos);
	const prev = prevPos(guide, pos);
	const labelOf = (p: GuidePos | null) => {
		if (!p) return null;
		const act = guide.find((a) => a.id === p.actId)!;
		return act.zones[p.zoneIndex]?.name ?? `${act.label} (no guide yet)`;
	};

	const selectZone = (index: number) => {
		goTo({ actId: activeAct.id, zoneIndex: index });
		// Clicking a guide zone while in an unknown area links the two.
		if (showLive && offGuide?.id) {
			const zone = activeAct.zones[index];
			if (zone && confirm(`Link area "${offGuide.id}" to ${zone.name}? Next time it will open that zone.`)) learnZone(offGuide.id, zone.name);
		}
	};

	const isDone = isZoneComplete(activeZone, completed);
	const markZoneDone = () => {
		if (!activeZone) return;
		setTasks(activeZone.tasks.map((t) => t.id), !isDone);
		// With autodetect on, the game decides where the player is.
		if (!isDone && !data.settings.autodetect && next) goTo(next);
	};

	// ── Patch warning ────────────────────────────────────────────────────
	const guidePatch = profileMap[profile]?.patch ?? "";
	const patchKey = `${profile}@${game.version ?? ""}`;
	const showPatchWarning = isPatchMismatch(guidePatch, game.version) && data.patchWarningDismissed !== patchKey;

	const run = data.runs[data.activeCharacter];

	return (
		<div className="app" ref={appRef}>
			<OverlayHeader
				profile={profile}
				activeActId={activeAct.id}
				clickThrough={clickThrough}
				onToggleClickThrough={toggleClickThrough}
				settingsOpen={settingsOpen}
				onOpenSettings={() => setSettingsOpen((o) => !o)}
				onCloseApp={() => window.overlay?.closeApp()}
				hideHotkey={displayAccelerator(data.settings.hotkeys.hide)}
			/>
			<Banners
				patchWarning={showPatchWarning ? { guidePatch, gameVersion: game.version ?? "" } : null}
				onDismissPatch={() => update((d) => ({ ...d, patchWarningDismissed: patchKey }))}
			/>
			{settingsOpen ? (
				<SettingsPanel data={data} game={game} guide={guide} isDev={isDev} />
			) : (
				<>
					<RunBar
						character={data.activeCharacter}
						level={playerLevel}
						targetLevel={showLive ? undefined : activeZone?.level}
						run={run}
						area={area}
						activeActId={activeAct.id}
						acts={guide}
						bestActStarts={data.bestActStarts}
					/>
					<ActTabs
						acts={guide}
						activeActId={activeAct.id}
						onSelectAct={(id) => {
							selectAct(id);
							setGemsOpen(false);
						}}
					/>

					{!gemsOpen && (
						<>
							<ProgressStrip zones={activeAct.zones} activeZoneIndex={activeZoneIndex} completed={completed} onZoneSelect={selectZone} />

							<main className="guideMain">
								{showLive && offGuide ? (
									<LiveZoneCard
										area={offGuide}
										playerLevel={playerLevel}
										note={zoneNoteOf(data, offGuide.name ?? offGuide.id ?? "")}
										onNoteChange={(t) => setZoneNote(offGuide.name ?? offGuide.id ?? "", t)}
										onShowGuide={() => setGuideViewFor(offGuide.since)}
										canLink={Boolean(offGuide.id) && activeAct.zones.length > 0}
									/>
								) : activeZone ? (
									<ZoneCard
										zone={activeZone}
										completed={completed}
										onToggleTask={toggleTask}
										autocompleteOnLeave={data.settings.autocompleteOnLeave ? "on" : "off"}
										playerLevel={playerLevel}
									/>
								) : area ? (
									// An act without a guide yet: still show the current zone.
									<LiveZoneCard
										area={area}
										playerLevel={playerLevel}
										note={zoneNoteOf(data, area.name ?? area.id ?? "")}
										onNoteChange={(t) => setZoneNote(area.name ?? area.id ?? "", t)}
										canLink={false}
									/>
								) : (
									<div className="emptyState">
										<div className="emptyTitle">{activeAct.label}</div>
										<div className="emptyText">No guide for this act yet.</div>
										{activeAct.subtitle && <div className="emptyText">{activeAct.subtitle}</div>}
										<div className="emptyText">Zone details appear here as you play.</div>
									</div>
								)}
							</main>

							<ZoneNav
								prevLabel={labelOf(prev)}
								nextLabel={labelOf(next)}
								isZoneDone={isDone}
								canCatchUp={canCatchUp(guide, pos, completed)}
								onPrev={() => prev && goTo(prev)}
								onNext={() => next && goTo(next)}
								onMarkDone={activeZone && !showLive ? markZoneDone : undefined}
								onCatchUp={() => catchUp(pos)}
								currentZoneName={activeZone?.name ?? null}
							/>
						</>
					)}

					<GemsPanel key={`${profile}:${activeAct.id}`} act={activeAct.id} profile={profile} open={gemsOpen} onToggle={() => setGemsOpen((o) => !o)} />
				</>
			)}
		</div>
	);
}

export default App;
