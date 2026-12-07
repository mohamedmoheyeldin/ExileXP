import { useEffect, useState, type RefObject } from "react";

// Click-through state and keeping the window as tall as the content.
export function useOverlayWindow(appRef: RefObject<HTMLDivElement | null>) {
	const [clickThrough, setClickThrough] = useState(false);

	useEffect(() => window.overlay?.onClickThroughChanged(setClickThrough), []);

	// With click-through on, the window ignores the mouse, including the
	// click-through button itself. While the cursor is over an element marked
	// [data-always-interactive], ask main to take mouse events again.
	useEffect(() => {
		if (!clickThrough) return;
		let lastInteractive = false;
		const onMove = (e: MouseEvent) => {
			const target = document.elementFromPoint(e.clientX, e.clientY);
			const interactive = target?.closest("[data-always-interactive]") != null;
			if (interactive !== lastInteractive) {
				lastInteractive = interactive;
				window.overlay?.setMouseInteractive(interactive);
			}
		};
		document.addEventListener("mousemove", onMove);
		return () => {
			document.removeEventListener("mousemove", onMove);
			window.overlay?.setMouseInteractive(false);
		};
	}, [clickThrough]);

	// The ResizeObserver also sees size changes inside children (expanding
	// gem notes) that don't re-render App.
	useEffect(() => {
		const el = appRef.current;
		if (!el) return;
		const push = () => {
			const h = el.offsetHeight;
			if (h > 0) window.overlay?.setWindowHeight(h);
		};
		push();
		const observer = new ResizeObserver(push);
		observer.observe(el);
		return () => observer.disconnect();
	}, [appRef]);

	const toggleClickThrough = async () => {
		const result = await window.overlay?.setClickThrough(!clickThrough);
		setClickThrough(Boolean(result));
	};

	return { clickThrough, toggleClickThrough };
}
