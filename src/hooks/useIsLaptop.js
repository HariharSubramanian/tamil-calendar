// ===========================================================================
// src/hooks/useIsLaptop.js
// Whether the laptop layout is showing. src/index.css decides how pages look, so
// use this only where the two layouts have different contents. The question must be
// the same as in src/index.css, word for word: very old browsers don't understand
// it, and then both choose the phone layout.
// ===========================================================================

import { useSyncExternalStore } from "react";

const laptop = window.matchMedia("(width >= 900px)");

function subscribe(onChange) {
  laptop.addEventListener("change", onChange);
  return () => laptop.removeEventListener("change", onChange);
}

export const useIsLaptop = () =>
  useSyncExternalStore(subscribe, () => laptop.matches);
