// ===========================================================================
// src/hooks/useMonthEffect.js
// Moves the old month's dates away, or the new month's dates in, when the calendar
// changes month, and draws a ring that grows out of today's date after the Today
// button. The effects themselves are in src/utils/monthEffects.js.
//
// `sheets` is the box around the dates, and its only child in React is the sheet with
// the dates. Call `prepare` just before changing the month: it keeps a copy of the old
// dates, which is on the page only while they move. From far away, the Today button
// flips through several pages: the ones in between are made here, with numbers only.
// ===========================================================================

import { useLayoutEffect, useRef } from "react";
import { MONTH_EFFECTS, monthEffect } from "../utils/monthEffects";
import { daysInMonth } from "../utils/reminderDates";
import { prefersReducedMotion } from "./useReducedMotion";

const MOST_PAGES = 4;
const PAGE_DELAY = 90; // each page starts this long after the one before, in ms

// Not getBoundingClientRect: a sheet that is still moving would measure wrong.
const heightOf = (sheet) => parseFloat(getComputedStyle(sheet).height);

const reversed = (frames) =>
  frames
    .map((frame) =>
      "offset" in frame ? { ...frame, offset: 1 - frame.offset } : frame,
    )
    .reverse();

// Only a picture: not read out, not tapped, not reached with the Tab key.
function asPicture(sheet) {
  sheet.className = "month-dates month-copy";
  sheet.setAttribute("aria-hidden", "true");
  sheet.setAttribute("inert", "");
  // For browsers without "inert". src/index.css stops the taps.
  for (const button of sheet.querySelectorAll("button")) button.tabIndex = -1;
  return sheet;
}

function copyOf(sheet) {
  const copy = sheet.cloneNode(true);
  // The sheet may still be moving, or have the ring.
  copy.removeAttribute("style");
  copy.querySelector(".day-ringing")?.classList.remove("day-ringing");
  return asPicture(copy);
}

// A month with only its numbers, in boxes like the real ones (Day in CalendarPage.jsx).
function plainMonth(year, month) {
  const sheet = document.createElement("div");
  const add = (parent, className) => {
    const child = document.createElement("div");
    child.className = className;
    parent.append(child);
    return child;
  };
  const first = new Date(year, month, 1);
  for (let i = 0; i < first.getDay(); i++) add(sheet, "");
  const days = daysInMonth(first.getFullYear(), first.getMonth() + 1);
  for (let day = 1; day <= days; day++) {
    const box = add(add(sheet, "day-box"), "day");
    add(box, "day-number").textContent = day;
  }
  return asPicture(sheet);
}

// The months just before arriving at today's month, in the order they are passed.
function monthsBetween(step, today) {
  const count = Math.min(Math.abs(step), MOST_PAGES) - 1;
  return Array.from({ length: Math.max(count, 0) }, (_, i) =>
    plainMonth(
      today.getFullYear(),
      today.getMonth() - Math.sign(step) * (count - i),
    ),
  );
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

// `between` is empty, except from far away.
function moveMonths(
  { sheets, effect, step, copy, between, oldHeight, forToday },
  onEnd,
) {
  const sheet = sheets.firstElementChild;
  const isNext = step > 0;
  // The pages that move, in order. Going forward, each one leaves and shows the one
  // after it; going back, each one arrives on top of the one before it.
  const pages = isNext ? [copy, ...between] : [...between, sheet];
  const under = isNext ? sheet : copy;
  const isDark = document.documentElement.dataset.mode === "dark";
  const lastDelay = (pages.length - 1) * PAGE_DELAY;

  const running = [];
  function move(element, frames, isReversed, timing) {
    const animation = element.animate(isReversed ? reversed(frames) : frames, {
      duration: effect.duration,
      easing: isNext ? effect.easing.next : effect.easing.previous,
      fill: "both", // no old position before the start, or just before the end
      ...timing,
    });
    running.push(animation);
    return animation;
  }

  const newHeight = heightOf(sheet);
  sheets.append(copy, ...between);
  sheets.classList.add("month-moving");
  sheets.classList.toggle("month-folding", Boolean(effect.folds));

  function end() {
    for (const animation of running) animation.cancel();
    for (const picture of [copy, ...between]) picture.remove();
    sheet.classList.remove("month-top", "month-flipping");
    sheet.style.transformOrigin = "";
    sheet.style.zIndex = "";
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

  let last;
  pages.forEach((page, i) => {
    const delay = i * PAGE_DELAY;
    page.classList.add("month-top");
    page.style.transformOrigin = effect.origin;
    page.style.zIndex = isNext ? pages.length - i : i + 1;
    last = move(page, effect.away, !isNext, { delay });
    if (effect.folds && !isDark) {
      const darken = [
        { filter: "brightness(1)" },
        { filter: "brightness(.9)" },
      ];
      move(page, darken, !isNext, { delay });
    }
    if (pages.length > 1) {
      // The shadow is there only from the page's own start, and not once it has left.
      const { boxShadow } = getComputedStyle(page);
      page.classList.add("month-flipping");
      move(page, [{ boxShadow }, { boxShadow }], false, {
        delay,
        fill: isNext ? "none" : "forwards",
      });
    }
  });
  if (effect.under) {
    move(under, effect.under, !isNext, { delay: isNext ? lastDelay : 0 });
  }
  move(
    sheets,
    [{ height: `${oldHeight}px` }, { height: `${newHeight}px` }],
    false,
    { duration: lastDelay + effect.duration },
  );
  last.onfinish = () => {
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

  // `step`: how many months later (or, below 0, earlier) the new month is; 0 is the
  // month that is showing. `forToday`: for the Today button, with the ring.
  function prepare(step, forToday = false) {
    const effect = MONTH_EFFECTS[monthEffect.get()];
    const sheet = sheets.current?.firstElementChild;
    if (!effect.away || !sheet?.animate || prefersReducedMotion()) return;
    prepared.current = {
      effect,
      step,
      forToday,
      copy: step === 0 ? null : copyOf(sheet),
      between: monthsBetween(step, today),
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
