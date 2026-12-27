// ===========================================================================
// src/hooks/useSwipe.js
// Calls onSwipe(1) for a swipe to the left (next) and onSwipe(-1) for one to the
// right (previous). Spread the result on the element: <div {...useSwipe(fn)}>.
//
// Touch events, because a browser stops sending pointer events as soon as it
// thinks the page is being scrolled. Nothing is blocked, so scrolling, tapping
// and zooming work as usual.
// ===========================================================================

import { useRef } from "react";

const MIN_DISTANCE = 50;
const EDGE = 24; // a phone's own "back" swipe starts here

const isZoomedIn = () => (window.visualViewport?.scale ?? 1) > 1.01;

export function useSwipe(onSwipe) {
  const start = useRef(null); // null when this touch can't be a swipe

  const forget = () => (start.current = null);

  return {
    onTouchStart(e) {
      const { clientX: x, clientY: y } = e.touches[0];
      const allowed =
        e.touches.length === 1 &&
        x >= EDGE &&
        x <= window.innerWidth - EDGE &&
        !isZoomedIn();
      start.current = allowed ? { x, y } : null;
    },
    onTouchMove(e) {
      if (e.touches.length > 1) forget();
    },
    onTouchEnd(e) {
      if (!start.current || e.touches.length > 0 || isZoomedIn()) {
        return forget();
      }
      const { clientX, clientY } = e.changedTouches[0];
      const across = clientX - start.current.x;
      const down = clientY - start.current.y;
      forget();
      if (
        Math.abs(across) >= MIN_DISTANCE &&
        Math.abs(across) > 2 * Math.abs(down)
      ) {
        onSwipe(across < 0 ? 1 : -1);
      }
    },
    onTouchCancel: forget,
  };
}
