---
description: Turn ExileXP's collected 1.0 game data into findings and proposed guide changes
---

Process the Path of Exile 2 1.0 data collected while playing, and propose updates to the guide. Read `docs/ROADMAP.md` ("1.0 data collection job" and "Game log reference") first.

## 1. Read the new data

Use the collector output if it exists, otherwise parse Client.txt directly.

- **Collector output** (preferred): `research/poe2-1.0/raw/` in a dev build, or `%APPDATA%\ExileXP\collector\` in a release build. Files: `areas.json`, `character-events.json`, `npc-dialogue.json`, `unknown-lines.json` (format: `electron/collector.ts`).
- **Client.txt fallback**: `C:\Program Files (x86)\Steam\steamapps\common\Path of Exile 2\logs\Client.txt` (or the folder in Settings). Parse it with the same rules as `electron/logParser.ts`, and only lines dated 2026-12-11 or later.
  - Process only bytes after the offset saved in `research/poe2-1.0/state.json` (`{ "clientLogPath": ..., "offset": ..., "lastRun": ... }`). If the file is smaller than the saved offset, the game rotated it: process the whole file.
  - Save the new offset when done.

Privacy rules, always:
- Never copy player chat (lines whose message starts with `#`, `$`, `%`, `&` or `@`).
- Strip IP and server addresses (`stripAddresses` in `electron/logSanitize.ts`) from anything you save.
- Never commit a raw Client.txt or anything under `research/poe2-1.0/raw/`.

## 2. Merge into research/poe2-1.0/

Merge into these files without dropping earlier entries:

- `areas.json`: one entry per area ID, with display name, every area level seen, first and last seen, visits, the order first entered, and whether `INTERNAL_TO_DISPLAY` maps it.
- `route.json`: the campaign route as the ordered list of area IDs first entered, grouped by act. The act comes from the ID prefix (`G5_*` = Act 5) or the town visited before.
- `levels.json`: character level on first entering each area.
- `deaths.json`: death counts per area.

## 3. Rewrite research/poe2-1.0/findings.md

Write it for the person maintaining the guide. Sections:

1. **Route so far**: by act, areas in the order entered, with area level and the character level on entry.
2. **New or unmapped area IDs**: every ID not in `INTERNAL_TO_DISPLAY` (`electron/logParser.ts`), with its display name.
3. **Deaths per zone**: the zones with the most deaths.
4. **Log format changes**: compare `unknown-lines.json` (or unmatched lines) against the regexes in `electron/logParser.ts`. Flag:
   - lines that look like level-ups, deaths, zone changes or the version line but don't match;
   - known patterns that stopped appearing.
5. **Character classes seen**: class and ascendancy names from level-up lines. Flag any missing from `src/data/classes.ts` (the Shadow and Duelist ascendancies, for example).

## 4. Propose code changes

Show these as diffs and wait for approval before applying them:

- New entries for `INTERNAL_TO_DISPLAY` (side areas map to their parent zone).
- Draft zone lists for `src/data/acts/act5.ts` and `act6.ts`: zone IDs, names and target levels from real play.
  - Target level = the median character level on entry, rounded, as a range when it spans more than one level.
  - Leave `tasks` empty, or as TODO placeholders. The route text is written by hand, in our own words. Never copy text from third-party guides.
- New ascendancy → class entries for `src/data/classes.ts`.
- Regex fixes in `electron/logParser.ts`, with a test in `tests/logParser.test.ts` using a synthetic line (documentation-range IPs only).

## 5. Update the roadmap

- Tick finished items in `docs/ROADMAP.md` with the date and commit hash.
- Add a dated line to `## Roadmap log`: what was processed (date range, number of areas) and what's next.
