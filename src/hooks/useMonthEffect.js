// ===========================================================================
// src/hooks/useMonthEffect.js
// Moves the old month's dates away, or the new month's dates in, when the calendar
// changes month, and draws a ring that grows out of today's date after the Today
// button. The effects themselves are in src/utils/monthEffects.js.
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
  copy.querySelector(".day-ringing")?.classList.remove("day-ringing");
  // For browsers without "inert". src/index.css stops the taps.
  for (const button of copy.querySelectorAll("button")) button.tabIndex = -1;
  return copy;
}

// Both of these start something and return what ends it, at any moment and more than
// once.
function ringToday(sheet) {
  const date = sheet.querySelector(".day-today");
  if (!date) return () => {};
  const box = date.parentElement;
  const blue = getComputedStyle(box).getPropertyValue("--primary-text").trim();
  const ring = date.animate(
    [
      { boxShadow: `0 0 0 0 ${blue}` },
      { boxShadow: "0 0 0 12px transparent" },
    ],
    { duration: 700, easing: "ease-out" },
  );
  box.classList.add("day-ringing");
  function end() {
    ring.cancel();
    box.classList.remove("day-ringing");
  }
  ring.onfinish = end;
  return end;
}

function moveMonths({ sheets, effect, step, copy, oldHeight, forToday }, onEnd) {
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
    sheets.removeEventListener("click", choose);
  }
  // On the way to today, a tap ends the effect and chooses the date that is then under
  // the finger. The taps arrive here because the moving dates take none.
  function choose(e) {
    if (e.target !== sheets) return;
    end();
    document.elementFromPoint(e.clientX, e.clientY)?.closest(".day")?.click();
  }
  if (forToday) sheets.addEventListener("click", choose);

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
  running[0].onfinish = () => {
    end();
    onEnd();
  };
  return end;
}

// `view` is the month shown and `sel` the chosen day. Any change of them, or of `today`,
// ends what is still running; something new starts only after `prepare`.
export function useMonthEffect(view, today, sel) {
  const sheets = useRef(null);
  const prepared = useRef(null);

  // `step`: above 0 for a later month, below 0 for an earlier one, and 0 for the month
  // that is showing. `forToday`: for the Today button, with the ring.
  function prepare(step, forToday = false) {
    const effect = MONTH_EFFECTS[monthEffect.get()];
    const sheet = sheets.current?.firstElementChild;
    if (!effect.away || !sheet?.animate || prefersReducedMotion()) return;
    prepared.current = {
      effect,
      step,
      forToday,
      copy: step === 0 ? null : copyOf(sheet),
      oldHeight: heightOf(sheet),
    };
  }

  // Before the browser paints, so the new month is never seen first.
  useLayoutEffect(() => {
    const change = prepared.current;
    prepared.current = null;
    if (!change) return;
    const box = sheets.current;
    let endRing = () => {};
    const startRing = () => {
      if (change.forToday) endRing = ringToday(box.firstElementChild);
    };
    let endMove = () => {};
    if (change.step === 0) startRing();
    else endMove = moveMonths({ sheets: box, ...change }, startRing);
    return () => {
      endMove();
      endRing();
    };
  }, [view, today, sel]);

  return { sheets, prepare };
}
