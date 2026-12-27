// ===========================================================================
// src/utils/reminderDates.js
// LOGIC ONLY — which dates a reminder falls on. The calendar, the list and the
// stored email dates all use this file, so they always agree.
//
//   - Date / anniversary: the same day and month each year. 29 February exists
//     only in leap years, so it is skipped in the others.
//   - Tamil star: worked out for each year (see starDate.js). When the star
//     comes twice in the month, the reminder's `starRepeat` decides which date
//     counts.
//
// Dates are "YYYY-MM-DD" strings. Use parseIso() to turn one into a Date:
// new Date("2027-01-15") means midnight in LONDON, which is still the 14th in
// the Americas.
// ===========================================================================

import { findStarDates } from "./starDate.js";

// `starRepeat` values. Reminders saved before v1.4.2 have none, so they use the
// default.
export const DEFAULT_STAR_REPEAT = "second";

// Leap years can be up to 8 years apart (2096 -> 2104).
const MAX_YEARS_AHEAD = 8;
const ONE_DAY_MS = 86400000;
const FIRST_YEAR = 1000; // rejects "90" typed for 1990

// ---------------------------------------------------------------------------
// Date helpers — all in the device's own calendar
// ---------------------------------------------------------------------------
export function toIso(date) {
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
}

export function parseIso(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate(); // month is 1–12
}

// Does this day and month exist in any year? 29 February does; 31 April doesn't.
export function isValidDayMonth(day, month) {
  return (
    Number.isInteger(day) &&
    Number.isInteger(month) &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(2000, month) // 2000 was a leap year
  );
}

// ---------------------------------------------------------------------------
// Which dates a reminder falls on
// ---------------------------------------------------------------------------
function chooseStarDates(dates, starRepeat = DEFAULT_STAR_REPEAT) {
  if (dates.length < 2 || starRepeat === "both") return dates;
  return starRepeat === "first" ? [dates[0]] : [dates.at(-1)];
}

// Every date a reminder falls on in one calendar year, earliest first. Can be
// none (29 February), one, or more than one (star birthdays).
export function reminderDatesInYear(reminder, year) {
  if (reminder.type === "dob") {
    const { day, month } = reminder;
    if (!isValidDayMonth(day, month) || day > daysInMonth(year, month)) {
      return [];
    }
    return [toIso(new Date(year, month - 1, day))];
  }

  if (reminder.type === "tamil") {
    const { tamilMonth, tamilStar, starRepeat } = reminder;
    // January belongs to the Margazhi that started the December before, so
    // look at the Tamil months starting in both years and keep this year's.
    return [year - 1, year]
      .flatMap((startYear) =>
        chooseStarDates(
          findStarDates(tamilMonth, tamilStar, startYear),
          starRepeat,
        ),
      )
      .filter((iso) => Number(iso.slice(0, 4)) === year);
  }

  return [];
}

// The next `count` dates on or after `fromDate`.
export function upcomingDates(reminder, count, fromDate = new Date()) {
  const from = toIso(fromDate);
  const startYear = fromDate.getFullYear();
  const dates = [];
  // Enough years for `count` 29 Februaries, and a limit for a reminder that
  // never has a date.
  const lastYear = startYear + MAX_YEARS_AHEAD * count;
  for (let year = startYear; year <= lastYear; year++) {
    for (const iso of reminderDatesInYear(reminder, year)) {
      if (iso >= from) dates.push(iso);
      if (dates.length === count) return dates;
    }
    // Nothing in 8 years means it never happens (e.g. an old "31 April").
    if (dates.length === 0 && year - startYear >= MAX_YEARS_AHEAD) break;
  }
  return dates;
}

// The next date on or after `fromDate`, or null if there never is one.
export function nextReminderDate(reminder, fromDate = new Date()) {
  return upcomingDates(reminder, 1, fromDate)[0] ?? null;
}

// Whole days from `fromDate` to a date string. 0 means today.
export function daysUntil(iso, fromDate = new Date()) {
  const from = parseIso(toIso(fromDate));
  // Rounded because a daylight-saving change makes one day 23 or 25 hours long.
  return Math.round((parseIso(iso) - from) / ONE_DAY_MS);
}

// Reminders for one month of the calendar: { dayOfMonth: [reminders] }.
export function remindersForMonth(reminders, year, monthIndex) {
  const byDay = {};
  for (const reminder of reminders) {
    for (const iso of reminderDatesInYear(reminder, year)) {
      const date = parseIso(iso);
      if (date.getMonth() !== monthIndex) continue;
      (byDay[date.getDate()] ??= []).push(reminder);
    }
  }
  return byDay;
}

// Nobody is born in a future year, but a wedding can be planned for one.
export function isFutureBirthYear({ occasion, year }, today = new Date()) {
  return occasion !== "anniversary" && year > today.getFullYear();
}

// What is wrong with a reminder's year, or "" if nothing is. The form shows this
// message, and yearsAt() shows no age for a year with a problem: versions before
// v1.4.2 saved some.
export function yearProblem({ day, month, year, occasion }, today = new Date()) {
  if (!Number.isInteger(year) || year < FIRST_YEAR) {
    return "Please enter the year with 4 digits, e.g. 1990.";
  }
  if (isFutureBirthYear({ occasion, year }, today)) {
    return "The birth year can’t be in the future.";
  }
  if (day > daysInMonth(year, month)) {
    return `There is no 29 February in ${year}. Please check the date.`;
  }
  return "";
}

// Age, or years married, on a date in `year`. Null when there is nothing
// sensible to show: no year, one the form would refuse, or none completed yet.
export function yearsAt(reminder, year, today = new Date()) {
  if (reminder.type !== "dob" || !reminder.year) return null;
  if (yearProblem(reminder, today)) return null;
  const years = year - reminder.year;
  return years > 0 ? years : null;
}
