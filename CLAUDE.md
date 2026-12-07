# ExileXP

An always-on-top Electron overlay that guides Path of Exile 2 players through the campaign. It reads the game's `Client.txt` log to detect the current zone and shows that zone's route steps, target level and (per class profile) gem setup. This repo is a fork of andreins/ExileXP being updated for PoE2 1.0 (launch: 2026-12-11), which adds Acts 5–6 and the Shadow and Duelist classes.

**Read docs/ROADMAP.md before starting work and update it when you finish.**

## Keeping the roadmap current

- Tick a finished item and add the date and short commit hash, e.g. `(done 2026-12-12, a1b2c3d)`.
- Add new work as unticked items under the right phase. Never delete items; strike through dropped ones with a one-line reason.
- Append a dated line to `## Roadmap log` at the end of `docs/ROADMAP.md` for every working session: what changed and what's next.
- Update `CHANGELOG.md` with every user-facing change.

## Project facts

| Item | Value |
|---|---|
| Repo on disk | `C:\Projects\ExileXP` (Windows 11; no WSL) |
| Remotes | origin = `git@github.com:mohamedmoheyeldin/ExileXP.git` (the fork); upstream = `https://github.com/andreins/ExileXP.git` |
| Commands | `npm install`, `npm run dev`, `npm run build`, `npm run dist` (installer + portable exe in `release/`), `npm run lint`, `npm run typecheck`, `npm test` |
| Stack | Electron main process (`electron/`), React 19 + Vite + TypeScript renderer (`src/`), ESLint |
| Guide data | `src/data/acts/*.ts`, `src/data/profiles/` |
| Log parsing | `electron/logParser.ts` (pure, tested), tailed by `electron/clientLogTail.ts`; game state in `electron/gameState.ts` |
| Saved data | `%APPDATA%\ExileXP\exilexp-data.json`; format and migration in `src/state/appData.ts`, changes through `src/state/actions.ts` |
| Data collector | `electron/collector.ts` → `research/poe2-1.0/raw/` in dev (git-ignored); `/collect-1.0-data` turns it into findings |
| PoE2 install on this PC | `C:\Program Files (x86)\Steam\steamapps\common\Path of Exile 2` (Steam) |
| Game log | `...\Path of Exile 2\logs\Client.txt` (also `LatestClient.txt` in the same folder) |
| Collected 1.0 data | `research/poe2-1.0/` |

## Working rules

- Run lint, typecheck and tests before every commit. Run `npm test` from PowerShell or after `cd "C:/Projects/ExileXP"`: with a lower-case drive letter in the working folder Vitest fails every suite (see the roadmap).
- Guide content goes in `src/data/`; never hardcode route text in components.
- Never commit a raw Client.txt, and strip IP and server addresses from anything saved from it.
- Write new class routes in your own words; don't copy text from third-party guides. The Monk profile's source guide isn't open source (see Licensing in the roadmap).
