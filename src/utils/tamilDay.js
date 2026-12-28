// ===========================================================================
// src/utils/tamilDay.js
// The words for a day's Tamil date and its star at Chennai sunrise. The calendar and
// the home page both use this, so they always agree.
// ===========================================================================

import { NAK_TAMIL_TO_SCRIPT } from "../data/nakshatras.js";
import { MONTH_TAMIL_TO_SCRIPT } from "../data/tamilMonths.js";
import { starOfDay, tamilDateOf } from "./starDate.js";

// "2026-12-28" -> { date: "மார்கழி 13", star: "மகம்", inEnglish: "Margazhi 13, Magham star" }
export function tamilDay(iso) {
  const { month, day } = tamilDateOf(iso);
  const star = starOfDay(iso);
  return {
    date: `${MONTH_TAMIL_TO_SCRIPT[month]} ${day}`,
    star: NAK_TAMIL_TO_SCRIPT[star],
    inEnglish: `${month} ${day}, ${star} star`,
  };
}

// "மார்கழி 13 · மகம்"
export function describeTamilDay(iso) {
  const { date, star } = tamilDay(iso);
  return `${date} · ${star}`;
}
