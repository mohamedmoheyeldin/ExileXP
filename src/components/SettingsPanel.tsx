import { useEffect, useRef, useState } from "react";
import type { ActGuide } from "../types/guide";
import type { Detected, GameState, HotkeyStatus, UpdateStatus } from "../types/overlay";
import type { AppData, Hotkeys } from "../state/appData";
import { profiles } from "../data/profiles/index";
import { baseClassOf } from "../data/classes";
import { acceleratorFromEvent, displayAccelerator } from "../lib/hotkeys";
import { formatDuration } from "../lib/time";
import {
	clearLearnedZones,
	deleteCharacter,
	exportBase64,
	exportJson,
	forgetZone,
	importText,
	profileOf,
	resetCharacter,
	resetEverything,
	resetRun,
	setProfile,
	setSetting,
	switchCharacter,
} from "../state/actions";
import { flush } from "../state/store";

type Props = {
	data: AppData;
	game: GameState;
	guide: ActGuide[];
	isDev: boolean;
};

const SOURCE_LABEL = { steam: "Steam", epic: "Epic Games", standalone: "Standalone client" } as const;

function Check({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
	return (
		<label className="settingsCheckLabel">
			<input type="checkbox" className="settingsCheckbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
			<span className="settingsLabel">{label}</span>
		</label>
	);
}

// Records a shortcut: focus the box and press the keys.
function HotkeyInput({ value, status, onChange }: { value: string; status?: HotkeyStatus["hide"]; onChange: (acc: string) => void }) {
	const [recording, setRecording] = useState(false);
	return (
		<span className="hotkeyField">
			<input
				className={`settingsInput hotkeyInput${status && !status.ok ? " hotkeyInput--bad" : ""}`}
				readOnly
				value={recording ? "Press keys…" : displayAccelerator(value)}
				onFocus={() => {
					setRecording(true);
					window.overlay?.suspendHotkeys(true);
				}}
				onBlur={() => {
					setRecording(false);
					window.overlay?.suspendHotkeys(false);
				}}
				onKeyDown={(e) => {
					e.preventDefault();
					if (e.key === "Escape") return e.currentTarget.blur();
					const acc = acceleratorFromEvent(e);
					if (!acc) return;
					onChange(acc);
					e.currentTarget.blur();
				}}
				title="Click, then press the new shortcut (Esc to cancel)"
			/>
			{status && !status.ok && <span className="hotkeyError">{status.error}</span>}
		</span>
	);
}

export default function SettingsPanel({ data, game, guide, isDev }: Props) {
	const { settings } = data;
	const profile = profileOf(data);
	const [toast, setToast] = useState<string | null>(null);
	const [importValue, setImportValue] = useState("");
	const [newCharName, setNewCharName] = useState("");
	const [detected, setDetected] = useState<Detected | null>(null);
	const [hotkeyStatus, setHotkeyStatus] = useState<HotkeyStatus | null>(null);
	const [update, setUpdate] = useState<UpdateStatus>({ state: "none" });
	const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		window.overlay?.getDetected().then(setDetected);
		window.overlay?.getHotkeyStatus().then(setHotkeyStatus);
		window.overlay?.getUpdateStatus().then((s) => s && setUpdate(s));
		return window.overlay?.onUpdateStatus(setUpdate);
	}, []);

	function showToast(msg: string) {
		if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
		setToast(msg);
		toastTimerRef.current = setTimeout(() => setToast(null), 2000);
	}

	async function copy(text: string, msg: string) {
		try {
			await navigator.clipboard.writeText(text);
			showToast(msg);
		} catch {
			showToast("Copy failed");
		}
	}

	// ── Characters ────────────────────────────────────────────────────────
	function handleAddCharacter() {
		const name = newCharName.trim();
		if (!name) return;
		if (data.characters[name]) return showToast(`"${name}" already exists`);
		switchCharacter(name);
		setNewCharName("");
		showToast(`Switched to "${name}"`);
	}

	// ── Game folder ───────────────────────────────────────────────────────
	async function handleBrowse() {
		const result = await window.overlay?.pickClientLogPath();
		if (result === null || result === undefined) return;
		if (result === "not-found") return showToast("Client.txt not found in that folder");
		setSetting("clientLogPath", result);
		showToast("Client.txt path updated");
		setTimeout(() => window.overlay?.getDetected().then(setDetected), 300);
	}

	async function handleRedetect() {
		setSetting("clientLogPath", "");
		const d = await window.overlay?.redetect();
		if (d) setDetected(d);
		showToast(d?.logPath ? "Game found" : "Path of Exile 2 not found");
	}

	// ── Hotkeys ───────────────────────────────────────────────────────────
	async function handleHotkey(action: keyof Hotkeys, acc: string) {
		const next = { ...settings.hotkeys, [action]: acc };
		setSetting("hotkeys", next);
		flush(); // main reads the saved hotkeys when it re-registers them
		const status = await window.overlay?.setHotkeys(next);
		if (status) setHotkeyStatus(status);
	}

	// ── Import / export / reset ───────────────────────────────────────────
	function handleImport() {
		if (!importValue.trim()) return;
		if (!confirm("Import? This replaces all current progress and settings.")) return;
		if (importText(importValue)) {
			setImportValue("");
			showToast("Imported");
		} else showToast("Not an ExileXP export");
	}

	const run = data.runs[data.activeCharacter];
	const collect = settings.collectData ?? isDev;
	const ch = data.characters[data.activeCharacter];
	const cls = ch?.className ? `${ch.className}${baseClassOf(ch.className) && baseClassOf(ch.className) !== ch.className ? ` (${baseClassOf(ch.className)})` : ""}` : null;

	return (
		<div className="settingsPanel">
			{toast && <div className="settingsToast">{toast}</div>}

			{/* Character */}
			<div className="settingsRow settingsRow--column">
				<span className="settingsLabel">Character</span>
				<div className="settingsPathRow">
					<select className="settingsInput" value={data.activeCharacter} onChange={(e) => switchCharacter(e.target.value)}>
						{!data.characters[data.activeCharacter] && <option value={data.activeCharacter}>{data.activeCharacter}</option>}
						{Object.entries(data.characters)
							.sort(([a], [b]) => a.localeCompare(b))
							.map(([name, rec]) => (
								<option key={name} value={name}>
									{name}
									{rec.className ? ` · ${rec.className}` : ""}
									{rec.level ? ` ${rec.level}` : ""}
								</option>
							))}
					</select>
					{data.characters[data.activeCharacter] && Object.keys(data.characters).length > 1 && (
						<button
							className="settingsLinkBtn"
							onClick={(e) => {
								e.currentTarget.blur();
								if (confirm(`Delete "${data.activeCharacter}" and its progress? This can't be undone.`)) deleteCharacter(data.activeCharacter);
							}}
						>
							Delete
						</button>
					)}
				</div>
				<div className="settingsPathRow">
					<input
						type="text"
						className="settingsInput"
						placeholder="New character name…"
						value={newCharName}
						onChange={(e) => setNewCharName(e.target.value)}
						onKeyDown={(e) => e.key === "Enter" && handleAddCharacter()}
						maxLength={48}
					/>
					<button className="settingsActionBtn" onClick={handleAddCharacter} disabled={!newCharName.trim()}>
						Add
					</button>
				</div>
				<Check checked={settings.followCharacter} onChange={(v) => setSetting("followCharacter", v)} label="Follow the character I'm playing (from the game log)" />
				<span className="settingsMuted">
					{game.character
						? `Log: ${game.character.name}, ${game.character.className}, level ${game.character.level}.`
						: "No character in the log yet: it shows up after the first level-up."}{" "}
					New characters get their own progress slot automatically.
				</span>
			</div>

			{/* Profile */}
			<div className="settingsRow settingsRow--column">
				<div className="settingsRow">
					<span className="settingsLabel">Guide</span>
					<div className="settingsSegmented">
						{profiles.map((p) => (
							<button
								key={p.id}
								className={`settingsSegBtn${profile === p.id ? " settingsSegBtn--active" : ""}`}
								onClick={(e) => {
									e.currentTarget.blur();
									setProfile(p.id);
								}}
								title={p.classes.length ? `Class profile for ${p.classes.join(", ")}` : "The base route works for every class"}
							>
								{p.label}
							</button>
						))}
					</div>
				</div>
				<span className="settingsMuted">
					{cls ? `Class: ${cls}. ` : ""}The base route works for every class. A class profile adds its own steps and gems where it has them and uses the base
					route everywhere else.
				</span>
			</div>

			{/* Autodetect */}
			<div className="settingsRow settingsRow--column">
				<Check checked={settings.autodetect} onChange={(v) => setSetting("autodetect", v)} label="Autodetect zone" />
				<Check checked={settings.focusTracking} onChange={(v) => setSetting("focusTracking", v)} label="Only show overlay when Path of Exile 2 is focused" />
				<Check checked={settings.followGameMonitor} onChange={(v) => setSetting("followGameMonitor", v)} label="Move the overlay to the game's monitor" />
				<Check
					checked={settings.autocompleteOnLeave}
					onChange={(v) => setSetting("autocompleteOnLeave", v)}
					label="Auto-complete previous zone when entering a new one"
				/>
				<span className="settingsMuted">
					{game.area?.name
						? `Now in: ${game.area.name}${game.area.level !== null ? ` (area level ${game.area.level})` : ""}.`
						: "No zone detected yet. Enter a zone in the game to check the log is being read."}
				</span>
			</div>

			{/* Game */}
			<div className="settingsRow settingsRow--column">
				<span className="settingsLabel">Path of Exile 2</span>
				<div className="detectedGrid">
					<span>Folder</span>
					<span title={detected?.gameDir ?? undefined}>
						{detected?.gameDir ?? "not found"}
						{detected && (detected.manual ? " (manual)" : detected.install ? ` (${SOURCE_LABEL[detected.install.source]})` : "")}
					</span>
					<span>Log</span>
					<span title={detected?.logPath ?? undefined}>{detected?.logPath ? detected.logPath.split(/[\\/]/).pop() : "not found"}</span>
					<span>Version</span>
					<span>{game.version ?? "not in the log yet (start the game once)"}</span>
					<span>Display</span>
					<span>
						{detected?.config
							? [detected.config.resolution, detected.config.windowMode, detected.config.language ? `language ${detected.config.language}` : null]
									.filter(Boolean)
									.join(", ") || "default"
							: "config file not found"}
					</span>
				</div>
				<div className="settingsPathRow">
					<button className="settingsActionBtn" onClick={handleBrowse} title="Pick the Path of Exile 2 folder; Client.txt is found automatically">
						Browse…
					</button>
					<button className="settingsActionBtn" onClick={handleRedetect} title="Search Steam libraries, Epic and the standalone client again">
						Re-detect
					</button>
				</div>
			</div>

			{/* Hotkeys */}
			<div className="settingsRow settingsRow--column">
				<span className="settingsLabel">Hotkeys</span>
				<div className="detectedGrid">
					<span>Hide / show</span>
					<HotkeyInput value={settings.hotkeys.hide} status={hotkeyStatus?.hide} onChange={(a) => handleHotkey("hide", a)} />
					<span>Click-through</span>
					<HotkeyInput value={settings.hotkeys.clickThrough} status={hotkeyStatus?.clickThrough} onChange={(a) => handleHotkey("clickThrough", a)} />
				</div>
			</div>

			{/* Run */}
			<div className="settingsRow settingsRow--column">
				<div className="settingsRow settingsRow--spaced">
					<span className="settingsLabel">Run: {run ? formatDuration(run.elapsedMs) : "not started"}</span>
					{run && (
						<button className="settingsLinkBtn" onClick={() => confirm(`Reset the run timer and deaths for "${data.activeCharacter}"?`) && resetRun()}>
							Reset run
						</button>
					)}
				</div>
				{run && (
					<div className="detectedGrid">
						{guide
							.filter((a) => run.actStarts[a.id] !== undefined || run.deaths[a.id])
							.map((a) => {
								const t = run.actStarts[a.id];
								const best = data.bestActStarts[a.id];
								return [
									<span key={`${a.id}l`}>{a.label}</span>,
									<span key={`${a.id}v`}>
										{t !== undefined ? `reached ${formatDuration(t)}` : ""}
										{t !== undefined && best !== undefined ? ` · best ${formatDuration(best)}` : ""}
										{run.deaths[a.id] ? ` · ☠ ${run.deaths[a.id]}` : ""}
									</span>,
								];
							})}
					</div>
				)}
				<span className="settingsMuted">Counts time spent in areas (at most 30 minutes per visit), from the game log.</span>
			</div>

			{/* Data collection */}
			<div className="settingsRow settingsRow--column">
				<Check checked={collect} onChange={(v) => setSetting("collectData", v)} label="Collect game data for guide updates" />
				<div className="settingsPathRow">
					<span className="settingsMuted">
						Saves area IDs, area levels, level-ups, deaths and NPC lines from 1.0 play to local files. Chat and server addresses are never saved.
					</span>
					<button className="settingsLinkBtn" onClick={() => window.overlay?.openCollectorFolder()}>
						Open folder
					</button>
				</div>
				<Check checked={settings.logDebug} onChange={(v) => setSetting("logDebug", v)} label="Log debug: save Client.txt lines the overlay doesn't recognise" />
				<div className="settingsPathRow">
					<span className="settingsMuted">Server addresses are removed before saving.</span>
					<button className="settingsLinkBtn" onClick={() => window.overlay?.openLogDebugFolder()}>
						Open folder
					</button>
				</div>
			</div>

			{/* Saved data */}
			<div className="settingsDivider" />
			<div className="settingsRow settingsRow--column">
				<div className="settingsRow settingsRow--spaced">
					<span className="settingsLabel">Progress backup</span>
					<button className="settingsLinkBtn" onClick={() => window.overlay?.openDataFolder()} title="Progress is saved in exilexp-data.json here">
						Open data folder
					</button>
				</div>
				<div className="settingsPathRow">
					<button className="settingsActionBtn" onClick={() => copy(exportJson(), "JSON copied")}>
						Copy as JSON
					</button>
					<button className="settingsActionBtn" onClick={() => copy(exportBase64(), "Export string copied")}>
						Copy as text string
					</button>
				</div>
				<textarea
					className="settingsTextarea"
					placeholder="Paste an export (JSON or text string) to import…"
					value={importValue}
					onChange={(e) => setImportValue(e.target.value)}
					rows={2}
					spellCheck={false}
				/>
				<button className="settingsActionBtn settingsActionBtn--full" onClick={handleImport} disabled={!importValue.trim()}>
					Import
				</button>
			</div>

			{/* Updates */}
			<div className="settingsRow settingsRow--column">
				<div className="settingsRow settingsRow--spaced">
					<span className="settingsLabel">ExileXP v{__APP_VERSION__}</span>
					{update.state === "ready" ? (
						<button className="settingsActionBtn" onClick={() => window.overlay?.installUpdate()}>
							Restart to update to v{update.version}
						</button>
					) : update.state === "available" ? (
						<a className="settingsLink" href={update.url} target="_blank" rel="noopener noreferrer">
							Download v{update.version}
						</a>
					) : (
						<button
							className="settingsLinkBtn"
							onClick={async () => {
								const s = await window.overlay?.checkForUpdate();
								if (s) setUpdate(s);
								if (!s || s.state === "none") showToast("No update found");
							}}
						>
							Check for updates
						</button>
					)}
				</div>
				{update.state === "downloading" && <span className="settingsMuted">Downloading v{update.version}…</span>}
				{update.state === "error" && <span className="settingsMuted">Update check failed: {update.message}</span>}
			</div>

			{/* Reset */}
			<div className="settingsDivider" />
			<div className="settingsRow settingsRow--spaced">
				<button
					className="settingsDangerBtn"
					onClick={() => confirm(`Reset progress for "${data.activeCharacter}" (${profile})? Other characters are not affected.`) && resetCharacter()}
				>
					Reset "{data.activeCharacter}"
				</button>
				<button
					className="settingsDangerBtn settingsDangerBtn--all"
					onClick={() => confirm("Reset EVERYTHING? All characters, settings and progress will be cleared.") && resetEverything()}
				>
					Reset everything
				</button>
			</div>

			{/* Learned zone mappings */}
			{Object.keys(data.learnedZones).length > 0 && (
				<>
					<div className="settingsDivider" />
					<div className="settingsRow settingsRow--column">
						<div className="settingsRow settingsRow--spaced" style={{ alignItems: "center" }}>
							<span className="settingsLabel">Linked area IDs ({Object.keys(data.learnedZones).length})</span>
							<button className="settingsLinkBtn" onClick={() => confirm("Forget every area you linked to a guide zone?") && clearLearnedZones()}>
								Clear all
							</button>
						</div>
						<div className="learnedList">
							{Object.entries(data.learnedZones)
								.sort(([a], [b]) => a.localeCompare(b))
								.map(([raw, name]) => (
									<div className="learnedRow" key={raw}>
										<code className="learnedRow__raw">{raw}</code>
										<span className="learnedRow__arrow">→</span>
										<span className="learnedRow__name">{name}</span>
										<button className="learnedRow__delete" onClick={() => forgetZone(raw)} title={`Forget ${raw}`}>
											✕
										</button>
									</div>
								))}
						</div>
					</div>
				</>
			)}

			{/* Credits */}
			<div className="settingsDivider" />
			<div className="settingsRow settingsRow--column settingsCredits">
				<span className="settingsLabel">Credits</span>
				<span className="settingsCredits__line">
					Monk leveling guide by{" "}
					<a className="settingsLink" href="https://www.youtube.com/@FGKorbyn21" target="_blank" rel="noopener noreferrer">
						@FGKorbyn21
					</a>
					.
				</span>
				<span className="settingsCredits__line">
					Base leveling guide derived from{" "}
					<a className="settingsLink" href="https://domistae.github.io/poe2-leveling/" target="_blank" rel="noopener noreferrer">
						domistae's poe2-leveling
					</a>
					.
				</span>
			</div>
		</div>
	);
}
