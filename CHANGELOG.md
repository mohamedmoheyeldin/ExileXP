# Changelog

All notable changes to ExileXP are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Preparing for Path of Exile 2 1.0 (December 11, 2026).

### Added
- **Act V and Act VI tabs.** They are empty until the 1.0 routes are written after launch, and are dimmed while they have no zones.
- **Patch warning.** The overlay reads the game version from Client.txt and shows a banner when the guide was written for a different patch (for example a 0.5 guide on a 1.0 game). It can be dismissed per game version.
- **Game version in Settings**, under the Path of Exile 2 folder.
- **Log debug mode** (Settings, off by default): saves every Client.txt line the overlay doesn't recognise to `%APPDATA%\ExileXP\log-debug\unmatched-<date>.log`, with server addresses removed. An "Open folder" button opens the folder.
- **Works for every class without a profile.** The base route (formerly "Standard") is the default; a class profile only adds its own steps where it has them.
- **Zone card for zones without a guide**: zone name, area level, your level against it, and time in the zone, all read from the game log. Shown for unwritten acts, hideouts and the endgame, with a personal note per zone.
- **Prev / Next cross into the next act**, including acts without a guide yet, instead of stopping at the end of an act.
- **Follows your character from the log**: name, class and level come from level-up lines. A new character gets its own progress slot and the profile for its class automatically. Ascendancy names map back to their class.
- **Level tracker**: your level next to each zone's target level, green when on track, amber or red when under or over.
- **Run timer, act splits and deaths**: time spent in areas per character, the time each act was reached with your best, and deaths per act. Reset from Settings.
- **Finds the game anywhere**: every Steam library (`libraryfolders.vdf`), Epic Games installs and the standalone client. Picks the newer of Client.txt and LatestClient.txt. Settings shows the detected folder, log, version and display settings, with **Re-detect**.
- **Moves to the game's monitor** when the game is on a different screen (can be turned off).
- **Configurable hotkeys** in Settings. A banner explains when a shortcut can't be registered because another program uses it.
- **Collect game data** (Settings; on in dev builds, opt-in in releases): records area IDs, area levels, level-ups, deaths and NPC lines from 1.0 play for updating the guide. Player chat and server addresses are never saved.
- **Installer with auto-update**: `ExileXP-<version>-setup.exe` installs per user and updates itself from GitHub Releases. The portable exe shows a notice and download link when a new version is out.

### Changed
- **Progress is saved to a file**, `%APPDATA%\ExileXP\exilexp-data.json` (with a `.bak` of the previous save), instead of browser storage, so it survives a cache clear and is easy to back up. Existing progress is moved over automatically on first start.
- Export and import now cover everything (all characters and settings), as readable JSON or a text string.
- Act tabs size to their labels so all seven fit in the overlay.

### Fixed
- A Client.txt location chosen in Settings is now used again after a restart.
- The zone the player is in at startup is no longer missed when the window loads after the log was read.
- With "Only show overlay when Path of Exile 2 is focused" on, the overlay no longer stays visible when another app whose process is named "electron" is in front. ExileXP now recognises its own windows by process ID.

## [0.1.0] — 2026-05-27

Initial public release.

### Added
- Standard and Monk class profiles with curated leveling content for Acts 1–4 + Interludes.
- Profile registry — adding a new class is a single file under `src/data/profiles/` plus a registry entry.
- Per-act **Skill Gems** panel (Monk only) — gem grid + support gems + collapsible Skill Gem Order / How to Play / Gem Level Up Priority sections. Interludes mirrors the Act 4 gem setup.
- Tempest Bell entries that fill in for Hollow Focus Technique are relabeled to **Hollow Focus** (one in Act 2 / Act 3, one of two in Act 4).
- **Zone autodetect** — Electron main process tails `logs/Client.txt` via `fs.watchFile` (1 s interval, rotation-safe) and pushes zone-entered events to the renderer.
- **Path of Exile 2 folder** picker in Settings (Electron native folder dialog). Default install locations on drives C–H are auto-detected at startup.
- **Click-through hot zone** — the on-screen toggle button stays clickable even with click-through ON, via renderer mousemove hit-tests against `[data-always-interactive]` elements.
- Always-on-top transparent overlay that auto-resizes to fit content via `ResizeObserver`.
- Per-profile progress storage (`poe2-overlay-progress:<profile>`); v2 → v3 storage migration.
- Base64 import/export of all progress + settings via clipboard.
- Per-profile reset and global reset.
- Mark-zone-complete auto-advances to the next zone when autodetect is off.
- Optional tasks render below mandatory ones (stable sort) regardless of authored order.
- "Target Level: N" zone badge.

### Known issues
- Gem icons are CSS-styled letter placeholders. Real PoE2 gem icons are tracked as a follow-up.
- No code signing — Windows SmartScreen will warn on first run. See README for the click-through.
- Auto-update via `electron-updater` is not wired up; users check the Releases page manually.
