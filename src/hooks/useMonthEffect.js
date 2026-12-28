// ===========================================================================
// src/hooks/useMonthEffect.js
// Moves the old month's dates away, or the new month's dates in, when the calendar
// changes month. The effects themselves are in src/utils/monthEffects.js.
//
// `sheets` is the box around the dates, and its only child in React is the sheet with
// the dates. Call `prepare` just before changing the month: it keeps a copy of the old
// dates, which is on the page only while they move.
// ===========================================================================

import { useLayoutEffect, useRef } from "react";
import { MONTH_EFFECTS, monthEffect } from "../utils/monthEffects";
import { prefersReducedMotion } from "./useReducedMotion";

// Not getBoundingClientRect: a sheet that is still moving would measure wrong.
const heightOf = (sheet) => parseFloat(getComputedStyle(sheet).height);

const reversed = (frames) =>
  frames
    .map((frame) =>
      "offset" in frame ? { ...frame, offset: 1 - frame.offset } : frame,
    )
    .reverse();

// A picture of the dates: not read out, not tapped, not reached with the Tab key.
function copyOf(sheet) {
  const copy = sheet.cloneNode(true);
  copy.className = "month-dates month-copy";
  copy.setAttribute("aria-hidden", "true");
  copy.setAttribute("inert", "");
  // For browsers without "inert". src/index.css stops the taps.
  for (const button of copy.querySelectorAll("button")) button.tabIndex = -1;
  return copy;
}

// Starts the effect and returns what ends it, at any moment and more than once.
function run({ sheets, effect, step, copy, oldHeight }) {
  const sheet = sheets.firstElementChild;
  const isNext = step > 0;
  const top = isNext ? copy : sheet;
  const under = isNext ? sheet : copy;
  const isDark = document.documentElement.dataset.mode === "dark";

  const timing = {
    duration: effect.duration,
    easing: isNext ? effect.easing.next : effect.easing.previous,
    fill: "both", // no old position in the last moment before the end
  };
  const running = [];
  const move = (element, frames, isReversed) =>
    running.push(element.animate(isReversed ? reversed(frames) : frames, timing));

  const newHeight = heightOf(sheet);
  sheets.append(copy);
  sheets.classList.add("month-moving");
  sheets.classList.toggle("month-folding", Boolean(effect.folds));
  top.classList.add("month-top");
  top.style.transformOrigin = effect.origin;

  function end() {
    for (const animation of running) animation.cancel();
    copy.remove();
    sheet.classList.remove("month-top");
    sheet.style.transformOrigin = "";
    sheets.classList.remove("month-moving", "month-folding");
  }

  move(top, effect.away, !isNext);
  if (effect.under) move(under, effect.under, !isNext);
  if (effect.folds && !isDark) {
    const darken = [{ filter: "brightness(1)" }, { filter: "brightness(.9)" }];
    move(top, darken, !isNext);
  }
  move(
    sheets,
    [{ height: `${oldHeight}px` }, { height: `${newHeight}px` }],
    false,
  );
  running[0].onfinish = end;
  return end;
}

// `view` is the month shown. Any change of it, or of `today`, ends an effect that is
// still running; a new one starts only after `prepare`.
export function useMonthEffect(view, today) {
  const sheets = useRef(null);
  const prepared = useRef(null);

  function prepare(step) {
    const effect = MONTH_EFFECTS[monthEffect.get()];
    const sheet = sheets.current?.firstElementChild;
    if (!effect.away || !sheet?.animate || prefersReducedMotion()) return;
    prepared.current = {
      effect,
      step,
      copy: copyOf(sheet),
      oldHeight: heightOf(sheet),
    };
  }

  // Before the browser paints, so the new month is never seen first.
  useLayoutEffect(() => {
    const change = prepared.current;
    prepared.current = null;
    if (change) return run({ sheets: sheets.current, ...change });
  }, [view, today]);

  return { sheets, prepare };
}
