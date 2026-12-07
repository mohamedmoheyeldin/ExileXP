import { useEffect, useState } from "react";
import type { GameState } from "../types/overlay";

const EMPTY: GameState = { version: null, running: null, area: null, character: null, deaths: 0 };

// What the log says about the game, kept current by the main process. Asks
// once on mount too, so state from before the window loaded isn't missed.
export function useGameState(): GameState {
	const [state, setState] = useState<GameState>(EMPTY);
	useEffect(() => {
		let cancelled = false;
		window.overlay?.getGameState().then((s) => {
			if (!cancelled && s) setState(s);
		});
		const unsub = window.overlay?.onGameState(setState);
		return () => {
			cancelled = true;
			unsub?.();
		};
	}, []);
	return state;
}
