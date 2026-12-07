# ExileXP 1.0 Roadmap

Dec 6, 2026 · @Mohamed Moheyeldin

## Summary

ExileXP v0.1.2 covers Acts 1–4 and the Interludes for patch 0.5, with two profiles (Standard and Monk). Path of Exile 2 1.0 launches on December 11, 2026 (Epic Games Store) and adds Acts 5–6 (24 new areas, 18 unique bosses), two new classes (Shadow and Duelist), a passive tree rework and changes to existing classes (GamingOnLinux). Without updates, the app gives no guidance after Act 4 and may give wrong advice before it.

The work is split into five phases. Phase 1 is what the app needs to be usable on launch day. Phases 2–5 fix, upgrade and extend it, roughly in priority order. Every item names the files it touches in your fork at `C:\Projects\ExileXP`.

Current app at a glance:

| Area | Today | Where |
|---|---|---|
| Guide content | Acts 1–4 + Interludes, patch 0.5 | `src/data/acts/*.ts` |
| Profiles | Standard, Monk | `src/data/profiles/` |
| Zone autodetect | Reads Client.txt (SCENE, "You have entered", "Generating level" lines); area-ID map hardcoded | `electron/clientLogTail.ts` |
| Focus hiding | Long-running PowerShell polling the foreground window | `electron/focusWatcher.ts` |
| State | Many localStorage keys, per profile and per character | `src/App.tsx` (774 lines) |
| Tests | None | — |
| Release | Unsigned portable exe built by a GitHub Action, no auto-update | `.github/workflows/release.yml` |

## For Claude Code

This roadmap is the project's plan of record. Claude Code works from it and keeps it current.

### Store it

1. Save this document as `docs/ROADMAP.md` in the repo, keeping every checkbox and heading.
2. Create `CLAUDE.md` at the repo root: a short project summary, the facts below, and a line saying "Read docs/ROADMAP.md before starting work and update it when you finish."

### Keep it updated

- When an item is done, tick it and add the date and short commit hash after it, e.g. (done 2026-12-12, a1b2c3d).
- Add newly discovered work as unticked items under the right phase. Never delete items; strike through dropped ones with a one-line reason.
- Append a dated line to a `## Roadmap log` section at the end of `docs/ROADMAP.md` for every working session: what changed and what's next.
- Update `CHANGELOG.md` with every user-facing change.

### Project facts

| Item | Value |
|---|---|
| Repo on disk | `C:\Projects\ExileXP` (Windows 11; no WSL) |
| Remotes | origin = `git@github.com:mohamedmoheyeldin/ExileXP.git` (the fork); upstream = `https://github.com/andreins/ExileXP.git` |
| Git setup | If `C:\Projects\ExileXP` has no `.git` folder yet: `git init -b main`, add both remotes, `git fetch origin`, `git reset --hard origin/main` |
| Commands | `npm install`, `npm run dev`, `npm run build`, `npm run dist` (portable exe) |
| Stack | Electron main process (`electron/`), React 19 + Vite + TypeScript renderer (`src/`), ESLint |
| PoE2 install on this PC | `C:\Program Files (x86)\Steam\steamapps\common\Path of Exile 2` (Steam) |
| Game log | `...\Path of Exile 2\logs\Client.txt` (also `LatestClient.txt` in the same folder) |
| Collected data | `research/poe2-1.0/` (see the data collection section) |

### Working rules

- Run lint, typecheck and tests before every commit.
- Guide content goes in `src/data/`; never hardcode route text in components.
- Never commit a raw Client.txt, and strip IP and server addresses from anything saved from it.
- Write new class routes in your own words; don't copy text from third-party guides (see Licensing below).

## Core requirements

Two rules apply to every phase: the app must keep working for any player, with or without a profile, and it must set itself up from the player's own PC and game log. Both are part of Phase 1.

### Works with or without a profile

- [x] Make profiles optional. "No profile" uses the base route, and a profile only overrides the zones it covers; anything it leaves out falls back to the base route. The base route (was "Standard") is the default; profiles list their `classes`. (done 2026-12-06, e23f2ea)
- [x] Never dead-end. Next, Prev and autodetect keep working past the end of the written guide, into unwritten acts and the endgame. Prev/Next cross acts; autodetect shows the live zone card for zones the guide doesn't cover. (done 2026-12-06, e23f2ea)
- [x] Show a generic zone card for any zone with no guide content: area name, area level, your level against it, and time spent in the zone, all read from the log. `LiveZoneCard`. (done 2026-12-06, e23f2ea)
- [x] Show a clear "no guide for this zone yet" state with a button to add a personal note, instead of an empty card. (done 2026-12-06, e23f2ea)
- [x] Keep progress per character, and create a character slot automatically the first time a new character name appears in the log. (done 2026-12-06, e23f2ea)
- [x] Let every class use the app on day one: class-specific extras (gem panel, build notes) appear only when a profile for that class exists. The gem panel only shows for profiles with gems; other classes get the base route. (done 2026-12-06, e23f2ea)

### Finds your info automatically

- [x] Find the game folder from Steam's `libraryfolders.vdf` (every Steam library, not just C:), the Epic Games manifests and the standalone client's default paths. On this PC it is the Steam path in Project facts. `electron/gameLocate.ts`. (done 2026-12-06, e23f2ea)
- [x] Find Client.txt from the game folder and pick the right one when both Client.txt and LatestClient.txt exist. Picks the more recently written file. (done 2026-12-06, e23f2ea)
- [x] Read the character name, class and level from the log, and select the matching character slot and profile. From `: Name (Class) is now level N` lines; ascendancies map to classes in `src/data/classes.ts`. (done 2026-12-06, e23f2ea)
- [x] Restore the current zone on startup by reading back through the log to the last `[SCENE] Set Source` line. Main keeps the game state and the renderer fetches it on mount. (done 2026-12-06, e23f2ea)
- [x] Detect when the game starts and closes (`LOG FILE OPENING` and `Closing game gracefully` lines) and when it gains or loses focus (`[WINDOW] Gained focus` / `Lost focus`). Parsed into the game state (`running`). The focus lines are parsed but not yet used for hiding: see the PowerShell item in Phase 2. (done 2026-12-06, e23f2ea)
- [x] Read the game's language and UI settings from its config file in `Documents\My Games\Path of Exile 2` (confirm the file name after launch). File is `poe2_production_Config.ini`; the 0.5 file has no language key, so Settings shows resolution and window mode, and the language only if present. (done 2026-12-06, e23f2ea)
- [x] Place the overlay on the monitor the game is running on. Setting "Move the overlay to the game's monitor". (done 2026-12-06, e23f2ea)
- [x] Show every detected value in Settings with a manual override, and a "Re-detect" button. Folder, log, version and display, with Browse (override) and Re-detect. (done 2026-12-06, e23f2ea)

## Phase 1 — Ready for 1.0 launch

Goal: on December 11 the overlay follows you from Act 1 to the end of Act 6 without wrong advice. Most of this can only be finished after launch, once the new zones exist in the game.

### Before launch (Dec 6–10)

- [x] Run `npm install` and `npm run dev` on your PC and confirm the overlay opens and reads Client.txt. (done 2026-12-06, e4132bf)
- [x] Add `act5` and `act6` to the `ActId` type in `src/types/guide.ts`, and empty `act5.ts` / `act6.ts` files registered in `src/data/acts/index.ts`. (done 2026-12-06, 6419866)
- [x] Make the Act tabs, progress strip and Gems panel handle more than four acts (`ActTabs.tsx`, `ProgressStrip.tsx`, `GemsPanel.tsx`). (done 2026-12-06, 6419866)
- [x] Add a "Patch" field to each profile and show a warning banner when the guide's patch doesn't match the game's. (done 2026-12-06, 6419866)
- [x] Add a log-debug mode that writes every unmatched Client.txt line to a file, so new 1.0 zones and log changes are easy to collect. (done 2026-12-06, 6419866)
- [ ] Check on launch day that the 1.0 Client.txt still has the `User agent: PoE poe2_production/tags/<version>` line the patch warning relies on, and that a 1.0 game shows the banner on the 0.5 profiles.
- [ ] On launch day, check the level-up (`: Name (Class) is now level N`) and death (`: Name has been slain.`) lines in a 1.0 Client.txt. They come from PoE 1's format and haven't been seen in a 0.5 log on this PC; the character tracker, death counter and collector rely on them.

### Launch week (Dec 11–18)

- [ ] Check that the three log patterns in `electron/clientLogTail.ts` still match 1.0's Client.txt (SCENE, "You have entered", "Generating level").
- [ ] Map the area IDs for all 24 Act 5–6 zones (from your own log or poe2db.tw) into the zone map.
- [ ] Re-check every Act 1–4 area ID, since GGG sometimes renames or splits zones in big patches.
- [ ] Write the Act 5 route: zones in order, required quests, bosses, rewards (permanent buffs, skill points, spirit), target levels.
- [ ] Write the Act 6 route the same way.
- [ ] Decide what happens to the Interludes in 1.0 (still a separate section, folded into the acts, or removed) and update `interludes.ts`.
- [ ] Re-verify target levels and rewards in Acts 1–4 against the 1.0 campaign.
- [ ] Update or retire the Monk profile and gem panel for 1.0, depending on whether its source guide is updated.
- [x] Add `shadow` and `duelist` to `ProfileId` so profiles can be added for them (content comes in Phase 4). Done differently: `BaseClass` in `src/data/classes.ts` lists all ten classes and profiles name the classes they cover. A Shadow or Duelist profile only needs a new `ProfileId` entry with its content. (done 2026-12-06, e23f2ea)
- [ ] Add the Shadow and Duelist ascendancy names to `src/data/classes.ts` once known, so their characters map to the right class.
- [ ] Update the README and CHANGELOG, bump to v0.2.0 and publish a release.

## Phase 2 — Fixes and code health

These are problems found by reading the code. None block launch, but most make every later change easier or safer.

### Bugs and fragile spots

- [x] Focus hiding treats any process named "electron" as ExileXP itself (`SELF_NAMES` in `electron/focusWatcher.ts`), by a name match, so any app whose process name contains "electron" also keeps the overlay visible. Match ExileXP's own process ID instead. (done 2026-12-06, 16cb180)
- [ ] The zone map lives in `electron/clientLogTail.ts` and its display names must match `zone.name` in the act files letter for letter. Key zones by area ID in one shared data file so a renamed zone can't silently break detection.
- [ ] The "You have entered" fallback regex is English-only. Players using a localized client lose that fallback; rely on area IDs first and document which languages work.
- [ ] Focus tracking runs a permanent PowerShell loop. Replace it with a native Win32 call (for example through koffi) to cut CPU use and antivirus false positives.
- [x] Hotkeys (Ctrl+Shift+X / H) are hardcoded and fail silently if another app owns them. Make them configurable and show an error when registration fails. Settings → Hotkeys; banner on failure. (done 2026-12-06, e23f2ea)
- [ ] Check window placement on multi-monitor setups and when a monitor is unplugged (the saved position may be off-screen).
- [ ] Personal notes exist only for zones without a guide (live zone card). Notes on guide zones and tasks are still to do (Phase 4 "Personal notes").

### Code structure

- [x] Split `src/App.tsx` (774 lines) into hooks and a small store (progress, settings, characters, autodetect). `src/state/` (store, actions, data format), `src/hooks/`, new components; App.tsx is ~230 lines. (done 2026-12-06, e23f2ea)
- [x] Replace the ten-plus loose localStorage keys with one versioned settings object and a migration step. `src/state/appData.ts`, version 1. (done 2026-12-06, e23f2ea)
- [x] Save progress to a JSON file in `%APPDATA%\ExileXP` through the main process, so it survives a cache clear and is easy to back up. `exilexp-data.json` plus `.bak`. (done 2026-12-06, e23f2ea)
- [ ] Remove leftover Vite template files (`src/assets/react.svg`, `vite.svg`, unused `index.css` rules).
- [ ] Add a schema check (for example zod) that validates profile and act data at build time: duplicate task IDs, unknown zone IDs, missing levels.

### Quality and tooling

- [x] Add Vitest with tests for the log parser (using sample Client.txt files), zone lookup and profile merging. (done 2026-12-06, 16cb180 + f6a7fba)
- [x] `.gitignore` ignores all of `.claude/`, so `.claude/commands/collect-1.0-data.md` (data collection job) can't be committed. Narrow it to `.claude/settings.local.json` when that command is added. Narrowed to local files; raw collector output and the command state are ignored. (done 2026-12-06, e23f2ea)
- [x] Add a CI workflow that runs lint, typecheck and tests on every push and pull request (today only the release workflow exists). (done 2026-12-06, f6a7fba + 1c2b5c2)
- [ ] Release workflow was moved to Node 24, checkout/setup-node v7, no dependency cache, and now runs the checks before building (f6a7fba, 1c2b5c2). It only runs on a tag, so it's untested: confirm on the v0.2.0 release.
- [ ] `softprops/action-gh-release` is on v2; v3 is out. Read its breaking changes and upgrade with the v0.2.0 release.
- [ ] Upgrade Electron, Vite and other dependencies, and turn on the renderer sandbox (context isolation is already on).
- [x] Fix the two existing ESLint errors (`App.tsx` setState in effect, `OverlayHeader.tsx` unused assignment) and add `npm run lint` / `npm run typecheck`. (done 2026-12-06, 6419866)
- [ ] `npm install` on this PC left Electron's binary unextracted (`node_modules/electron/dist` had one file; its install script exits 0 silently). Worked around by extracting the cached zip from `%LOCALAPPDATA%\electron\Cache` with Windows `tar`. Document it in the README or find the cause.
- [x] The log tail sends its startup catch-up (current zone, scene cleared) right after the window is created, possibly before the renderer is listening. Game version is fetched on demand to avoid this; check whether the zone catch-up is ever lost and fix it the same way. Game state is fetched on mount. (done 2026-12-06, e23f2ea)
- [ ] Vitest fails every suite with "Cannot read properties of undefined (reading 'config')" when run from a working folder with a lower-case drive letter (`c:\Projects\ExileXP`, as the Claude Code bash tool starts). Run tests from PowerShell or after `cd "C:/Projects/ExileXP"`. CI isn't affected. Setting the Vitest `root` didn't help; report upstream or find the cause.
- [ ] The release workflow now builds the installer, uploads `latest.yml` and the blockmap, and signs when `WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD` secrets exist. Confirm all of it on the v0.2.0 release, and that an installed v0.2.0 updates to the next release.

## Phase 3 — Upgrades to existing features

These make what the app already does look and work better.

### Overlay and UI

- [ ] Real gem icons instead of the letter placeholders (a known issue in the changelog).
- [ ] Compact mode: only the current zone's next task and target level, for a smaller footprint mid-fight.
- [ ] Opacity, font size and scale sliders in Settings, plus a per-resolution layout preset (1080p, 1440p, 4K).
- [ ] Lock and unlock the overlay's position, and snap it to screen edges.
- [ ] Show the next zone and the next required task at the bottom of each zone card.
- [ ] Clearer marks for bosses, permanent rewards and skippable content (icons and colour), plus a light theme.

### Autodetect and progress

- [ ] Auto-tick tasks that can be read from the log (zone entered, boss area entered, waypoint used).
- [x] Detect the character's name and class from Client.txt and switch to the matching character slot and profile automatically. Same as the core requirement. (done 2026-12-06, e23f2ea)
- [ ] Undo for the last tick and the last "catch up to current zone".
- [x] Progress export as a readable JSON file as well as base64. Copy as JSON or as a text string; import takes both. (done 2026-12-06, e23f2ea)
- [x] Clear "not mapped yet" state in the header for zones the app doesn't know, with a one-click way to map them. The live zone card names the unknown area ID; clicking a zone in the strip links it. (done 2026-12-06, e23f2ea)

### Settings

- [x] Detect PoE2 installs from Steam's library files and the Epic manifest, not only fixed drive paths. Same as the core requirement. (done 2026-12-06, e23f2ea)
- [ ] Start with Windows, and start minimized to the tray.
- [ ] A first-run setup screen: game folder, profile, hotkeys.

## Phase 4 — New features

These go beyond the original app. The first group uses data the game already writes to Client.txt, so it needs no extra setup from the player.

### Uses the game log

- [x] Level tracker: read "is now level N" lines and show your level against the zone's target level, coloured green, amber or red. Run bar and zone card compare with the zone's target level. (done 2026-12-06, e23f2ea)
- [x] Over/under-level warning: compare your level with the area level from the "Generating level X area" line and warn before the XP penalty kicks in. The live zone card compares your level with the area level, using a 3 + level/16 safe range (an approximation of the XP penalty). (done 2026-12-06, e23f2ea)
- [x] Run timer and splits: time each zone and act from log timestamps, save personal bests and show ahead/behind like a speedrun splitter. Time spent in areas (capped at 30 min per visit), act splits with personal bests in Settings. No live ahead/behind display yet. (done 2026-12-06, e23f2ea)
- [x] Death counter: count deaths per act and per run. (done 2026-12-06, e23f2ea)
- [ ] Run history: a summary after each campaign run (total time, deaths, slowest zones) to compare league starts.

### Guides and builds

- [ ] Profiles for every class: Warrior, Ranger, Huntress, Mercenary, Witch, Sorceress, Monk, Druid, plus the new Shadow and Duelist.
- [ ] Guide editor: edit or write a class guide inside the app, then export it as a JSON file to share or send upstream (from the original roadmap).
- [ ] Guide import: load community guides from JSON files or a URL, with a folder of user guides next to the built-in ones.
- [ ] Spell planner: choose your own skills and supports per act and show them in the Gems panel (from the original roadmap).
- [ ] Path of Building import: read a PoB2 build code to fill the gem plan automatically.
- [ ] Personal notes: your own note on any zone or task, kept across runs.

### Campaign helpers

- [ ] Rewards tracker: a running total of permanent campaign rewards (passive points, spirit, resistances, life) with missed ones flagged.
- [ ] Vendor regex presets: extend `src/data/shopRegex.ts` with one-click search strings per act (movement speed boots, +skill level weapons, resistances), copied to the clipboard.
- [ ] Zone layout tips: short text tips or small images for the exit or boss location in maze-like zones.
- [ ] After-campaign checklist: first steps into the endgame Atlas once Act 6 is done.

### Optional and experimental

- [ ] Stream mode: a browser-source page for OBS that mirrors the current zone and timer.
- [ ] Translated UI: UI text in other languages, starting with the languages PoE2 ships in.
- [ ] Buff mirror: the design already in `docs/plans/buff-mirror.md`. It reads pixels from the screen, so it should be opt-in and labelled as use-at-your-own-risk.
- [ ] Ask the guide: a question box answered by a local model from the loaded guide text ("where's the next waypoint?"), off by default.

## Phase 5 — Distribution and polish

- [x] Auto-update: wire up electron-updater against GitHub Releases, so a guide fix reaches players without a manual download. NSIS installer updates itself; the portable exe checks GitHub's latest release and links to it. (done 2026-12-06, e23f2ea)
- [ ] Guide updates without a new exe: load guide data from a versioned JSON file the app can download, so route fixes don't need a full release.
- [ ] Code signing: sign the exe to remove the SmartScreen warning (SignPath offers free signing for open-source projects; Azure Trusted Signing is a low-cost paid option).
  - Wired up in e23f2ea: electron-builder signs from the `WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD` repository secrets, and builds unsigned without them. Still needed: get a certificate (SignPath for open source, or Azure Trusted Signing) and add the secrets. See `docs/SIGNING.md`.
- [x] Installer option: an NSIS installer next to the portable exe, with Start Menu entry and uninstaller. Per-user NSIS installer next to the portable exe. (done 2026-12-06, e23f2ea)
- [ ] winget listing so it installs with one command.
- [ ] Docs: new screenshots, a short GIF of autodetect, a CONTRIBUTING guide and a guide-format reference for people writing profiles.
- [ ] Issue templates: "wrong route step", "unmapped zone" (with the log line), "bug".
- [ ] Upstream: send the fixes and 1.0 content back to andreins/ExileXP as pull requests, or agree with him on how your fork and his repo relate.

## 1.0 data collection job

The job gathers what's needed to update the app from real 1.0 play: area IDs, the campaign route, area levels, level-ups, deaths and NPC dialogue. It is part of the project in two pieces, built as part of Phase 1. No scheduled task runs yet; that comes later and is optional.

### Piece 1 — Collector inside ExileXP

- [x] Add a "Collect game data" setting (on by default in dev builds, opt-in in releases). (done 2026-12-06, e23f2ea)
- [x] While tailing Client.txt, the main process writes these files to `%APPDATA%\ExileXP\collector\` (dev builds: `research/poe2-1.0/raw/` in the repo): (done 2026-12-06, e23f2ea)
  - `areas.json`: area ID, display name, area level, first and last seen, visit count, order first entered, and whether the ID is already mapped.
  - `character-events.json`: level-ups, deaths, character name and class, each with the area at that moment.
  - `npc-dialogue.json`: NPC speech lines with area and time (last 500), for detecting quest steps.
  - `unknown-lines.json`: de-duplicated sample of game-related lines the parser doesn't recognise, with counts (max 300), so log format changes are noticed.
- [x] Strip IP and server addresses before anything is written, and ignore lines dated before 2026-12-11 (pre-1.0). (done 2026-12-06, e23f2ea)

### Piece 2 — Claude Code command

- [x] Add `.claude/commands/collect-1.0-data.md`, a slash command that: (done 2026-12-06, e23f2ea)
  1. Reads the collector output, or parses Client.txt directly if the collector isn't built yet (only lines newer than the last run, tracked in `research/poe2-1.0/state.json`; process the whole file if it shrank, since the game rotated it).
  2. Merges the results into `research/poe2-1.0/` without dropping earlier data.
  3. Rewrites `research/poe2-1.0/findings.md`: route so far by act in order entered, new or unmapped area IDs, character level on entering each zone, deaths per zone, and any log format change against the regexes in `electron/clientLogTail.ts`.
  4. Proposes code changes: new area IDs for the zone map, draft `act5.ts` / `act6.ts` zone lists, and target levels from real play.
  5. Ticks finished roadmap items and adds a Roadmap log line.
- [ ] Optional, later: a scheduled task that runs this command every few hours during launch weeks while the PC is on. It isn't set up yet.

How to use it at launch: play with the collector on, run `/collect-1.0-data` after each session, review `findings.md`, then accept or edit the proposed data changes.

## Game log reference

These facts come from the real Client.txt on this PC (patch 0.5, sessions on Dec 1–5, 2026, about 200 KB). Re-check them against 1.0 logs.

| What | Log line (example) | Use |
|---|---|---|
| Line format | `2026/12/05 14:29:04 23320562 2caa22f9 [DEBUG Client 25088] <message>` | Date, time, ms counter, hash, level, process ID |
| Area loaded | `Generating level 65 area "HideoutVampireManor" with seed 1` | Internal area ID and area level |
| Zone name | `[SCENE] Set Source [Bloodreaver Manor Hideout]` | Display name; ignore `(null)` and `(unknown)` |
| Zone change starts | `Connecting to instance server at <ip>:<port>` | Marks a load; contains an IP, never store it |
| NPC speech | `Doryani: <text>` | Quest-step detection |
| Game opened / closed | `***** LOG FILE OPENING *****`, `Closing game gracefully` | Session start and end |
| Focus | `[WINDOW] Gained focus`, `[WINDOW] Lost focus` | Could replace the PowerShell focus watcher |
| Game version | `[HTTP2] User agent: PoE poe2_production/tags/0.5.5h Windows x64` | Once per game start; drives the patch warning |

Not seen in this sample, so verify after launch: `You have entered X.` (the app's fallback pattern), level-up lines, death lines and character names. The sample only covers hideout and Atlas visits.

The focus lines also feed Phase 2: if they turn out to be reliable, the app can hide and show the overlay from the log instead of running a PowerShell loop.

## Order of work and notes

1. Now to Dec 10: the "Before launch" items in Phase 1, plus the focus-watcher bug and tests for the log parser from Phase 2.
2. Dec 11–18: play through 1.0 with log-debug on, then map zones and write Acts 5–6. Ship v0.2.0.
3. Late December: the rest of Phase 2 (App.tsx split, settings store, CI) so new features land on solid code.
4. January: the log-based features from Phase 4 (level tracker, timer, death counter) and a profile for the class you play.
5. After that: Phase 3 upgrades, the guide editor and planner, then Phase 5.

**Licensing:** the code is MIT, so you can change and publish it if you keep the copyright notice. The Standard profile is based on Domistae's MIT-licensed guide and is safe to build on. The Monk profile is based on FGKorbyn21's Mobalytics guide, which isn't open source; write new class routes yourself or get the author's permission before publishing copied content.

**Game rules:** everything here only reads Client.txt or shows your own data, which keeps it in the same category as other public overlays. The buff mirror reads the screen and is the only item that moves toward the grey area.

**Open question:** whether 1.0 keeps the Interludes as a separate part of the campaign. Check on launch day before writing the Act 5–6 data.

## Roadmap log

- 2026-12-06 — Set up git in `C:\Projects\ExileXP` (init, origin + upstream remotes, reset to origin/main at ddb8255; local copy only differed by a missing `.github/` and image metadata). Added `docs/ROADMAP.md` and `CLAUDE.md`. Next: Phase 1 "Before launch" items, starting with `npm install` / `npm run dev`.
- 2026-12-06 — Phase 1 "Before launch" done: npm install + dev run (tail found the Steam Client.txt, game 0.5.5h); Act V/VI added (empty) with tabs that fit 460 px; patch field + mismatch banner from the Client.txt version line; log-debug mode; existing lint errors fixed and lint/typecheck scripts added. Next: Phase 2 focus-watcher PID fix and Vitest tests for the log parser (per "Order of work"), then launch-week items on Dec 11.
- 2026-12-06 — Phase 2: focus watcher now matches ExileXP by process ID (checked live: the overlay's own window reports as "electron" with an ExileXP PID). Log parsing moved to electron/logParser.ts; Vitest added with 33 tests over a synthetic 0.5 log. Next: zone lookup and profile merge tests, CI workflow, then launch-week items on Dec 11.
- 2026-12-06 — Phase 2: zone lookup and profile merge tests (57 tests total; same-name zone choice moved from App.tsx to zoneLookup.pickZoneHit; data checks for unique zone/task IDs and valid override zone IDs). CI workflow added and green on GitHub (Windows, Node 24). Release workflow updated but untested until the next tag. Next: launch-week items on Dec 11.
- 2026-12-06 — Core requirements and more (e23f2ea): profiles optional (base route default, profiles picked by class from the log), live zone card for zones without a guide with personal notes, Prev/Next across acts. Game found via Steam libraries/Epic/standalone, character and level from the log with auto-created slots, overlay follows the game's monitor, detected values and Re-detect in Settings. 1.0 data collector and `/collect-1.0-data`. App.tsx split into store/actions/hooks; progress saved to `exilexp-data.json` with migration; configurable hotkeys; level tracker, run timer with splits, death counter; NSIS installer with auto-update; signing wired but needs a certificate. 95 tests. Found that Vitest breaks with a lower-case drive letter in the working folder. Next: on launch day check the version, level-up and death lines, play with the collector on and run `/collect-1.0-data`, then write Acts 5–6 and ship v0.2.0.
