// ===========================================================================
// src/utils/buildOccurrences.js
//
// The upcoming dates stored on each reminder:
//   ["2027-06-26", "2028-07-01", ...]
//
// The email function finds today's reminders by searching these lists. It never
// works out Tamil dates itself — the browser does that and saves the answer.
// ===========================================================================

import { toIso, upcomingDates } from "./reminderDates.js";

const DEFAULT_COUNT = 5;
const MIN_FUTURE_DATES = 3;

// The next `count` dates, starting from today.
export function buildOccurrences(
  reminder,
  count = DEFAULT_COUNT,
  fromDate = new Date(),
) {
  return reminder ? upcomingDates(reminder, count, fromDate) : [];
}

// Checks a reminder's stored dates. Returns the corrected list if they are
// wrong or running low, or null if they are fine. Dates that have simply passed
// don't count as wrong, so this doesn't trigger a save after every birthday.
export function correctedOccurrences(reminder, fromDate = new Date()) {
  const fresh = buildOccurrences(reminder, DEFAULT_COUNT, fromDate);
  const today = toIso(fromDate);
  const stored = Array.isArray(reminder.occurrences)
    ? reminder.occurrences.filter((iso) => iso >= today)
    : [];

  if (fresh.length === 0) return stored.length > 0 ? [] : null;

  const correct = stored.every((iso, i) => iso === fresh[i]);
  return correct && stored.length >= MIN_FUTURE_DATES ? null : fresh;
}
