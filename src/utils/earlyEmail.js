// ===========================================================================
// src/utils/earlyEmail.js
// LOGIC ONLY — the early email of a reminder (`earlyDays`), for the form. The daily
// email function decides by itself, in functions/emailPlan.js; tests check that the
// two agree.
// ===========================================================================

import { dateWithoutYear, fullDate } from "./fullDate.js";
import { parseIso, toIso, upcomingDates } from "./reminderDates.js";

// The number of days saved, and its words. A month is 30 days.
export const EARLY_CHOICES = [
  [1, "1 day before"],
  [3, "3 days before"],
  [7, "1 week before"],
  [14, "2 weeks before"],
  [30, "1 month before"],
];

// What is saved, or null for "Off": a missing or unknown value means off.
export const readEarlyDays = (value) =>
  EARLY_CHOICES.some(([days]) => days === value) ? value : null;

// Two dates of one star in the same Tamil month are about 27 days apart.
const PAIR_DAYS = 40;

const daysBefore = (date, days) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() - days);

// The next date that gets an early email. With "both dates", that is only the first of
// the two, so the days before today are looked at too: its first date may be over.
function nextDate(reminder, today) {
  const dates = upcomingDates(reminder, 5, daysBefore(today, PAIR_DAYS)).map(parseIso);
  return dates.find((date) => {
    if (date < today) return false;
    if (reminder.starRepeat !== "both") return true;
    return !dates.some((d) => d < date && d > daysBefore(date, PAIR_DAYS));
  });
}

// { date } of the next early email, { tooLate: true } if its day is over for the next
// date, or null if the reminder has no date. `today` is the start of the day.
export function nextEarlyEmail(reminder, earlyDays, today) {
  const next = nextDate(reminder, today);
  if (!next) return null;
  const date = daysBefore(next, earlyDays);
  return date < today ? { tooLate: true } : { date: toIso(date) };
}

// "Wednesday, 9 December", with the year only when it is not this year, as in the
// emails.
export function earlyDateInWords(iso, today) {
  const date = parseIso(iso);
  return date.getFullYear() === today.getFullYear()
    ? dateWithoutYear(date)
    : fullDate(date);
}
