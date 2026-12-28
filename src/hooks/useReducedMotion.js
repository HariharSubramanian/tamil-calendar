// Whether the device asks for less motion. `prefersReducedMotion` is for asking once.
import { useSyncExternalStore } from "react";

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

function subscribe(onChange) {
  reduced.addEventListener("change", onChange);
  return () => reduced.removeEventListener("change", onChange);
}

export const prefersReducedMotion = () => reduced.matches;

export const useReducedMotion = () =>
  useSyncExternalStore(subscribe, prefersReducedMotion);
