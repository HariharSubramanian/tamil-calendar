// ===========================================================================
// src/hooks/useIsLaptop.js
// Whether the laptop layout is showing. src/index.css decides how pages look, so
// use this only where the two layouts have different contents. The width must be
// the same as in src/index.css.
// ===========================================================================

import { useSyncExternalStore } from "react";

const laptop = window.matchMedia("(min-width: 900px)");

function subscribe(onChange) {
  laptop.addEventListener("change", onChange);
  return () => laptop.removeEventListener("change", onChange);
}

export const useIsLaptop = () =>
  useSyncExternalStore(subscribe, () => laptop.matches);
