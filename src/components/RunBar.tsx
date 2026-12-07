import type { ActGuide, ActId } from "../types/guide";
import type { RunStats } from "../state/appData";
import type { AreaInfo } from "../types/overlay";
import { useNow } from "../hooks/useNow";
import { formatDuration } from "../lib/time";
import { compareToTarget, LEVEL_STATUS_TEXT } from "../lib/levels";

type Props = {
	character: string;
	level: number | null;
	targetLevel: string | undefined;
	run: RunStats | undefined;
	area: AreaInfo | null;
	activeActId: ActId;
	acts: ActGuide[];
	bestActStarts: Partial<Record<ActId, number>>;
};

// One line under the header: character and level against the zone's
// target, run time, and deaths in this act and in total.
export default function RunBar({ character, level, targetLevel, run, area, activeActId, acts, bestActStarts }: Props) {
	const ticking = area !== null;
	const now = useNow(ticking);
	const elapsed = (run?.elapsedMs ?? 0) + (area ? Math.max(0, Math.min(now - area.since, 30 * 60 * 1000)) : 0);
	const deathsAct = run?.deaths[activeActId] ?? 0;
	const deathsTotal = Object.values(run?.deaths ?? {}).reduce((a, b) => a + (b ?? 0), 0);
	const status = level !== null ? compareToTarget(level, targetLevel) : null;

	const splits = acts
		.filter((a) => run?.actStarts[a.id] !== undefined)
		.map((a) => {
			const t = run!.actStarts[a.id]!;
			const best = bestActStarts[a.id];
			const diff = best !== undefined && best !== t ? ` (best ${formatDuration(best)})` : "";
			return `${a.label} reached at ${formatDuration(t)}${diff}`;
		});
	const title = [`Run time (time spent in areas)`, ...splits].join("\n");

	return (
		<div className="runBar">
			<span className="runBar__char" title="Character (Settings → Character)">
				{character}
				{level !== null && (
					<span
						className={`runBar__level levelText--${status ?? "ok"}`}
						title={status ? `Level ${level}: ${LEVEL_STATUS_TEXT[status]} for this zone (target ${targetLevel})` : `Level ${level}`}
					>
						{" "}Lv {level}
					</span>
				)}
			</span>
			<span className="runBar__stats">
				<span className="runBar__time" title={title}>
					⏱ {formatDuration(elapsed)}
				</span>
				<span className="runBar__deaths" title={`Deaths: ${deathsAct} this act, ${deathsTotal} this run`}>
					☠ {deathsAct}
					{deathsTotal !== deathsAct && <span className="runBar__muted">/{deathsTotal}</span>}
				</span>
			</span>
		</div>
	);
}
