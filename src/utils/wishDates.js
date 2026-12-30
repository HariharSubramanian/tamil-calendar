// ===========================================================================
// src/utils/wishDates.js
// LOGIC ONLY — when a saved wish is shown, and the words for it. The calendar, the
// Reminders page and the page that sends a wish all use this file, so they agree.
//
// A wish is shown from the day before the date until 3 days after it. The rest of
// the app only knows the NEXT date, so this looks for it from 3 days ago.
// ===========================================================================

import { daysUntil, nextReminderDate } from "./reminderDates.js";
import { hasWish } from "./savedWish.js";

const DAYS_BEFORE = 1;
const DAYS_AFTER = 3;

// The date whose wish can be sent now, or null: { date, days, sent }. `days` is 1
// for tomorrow, 0 for today and -2 for 2 days ago.
export function wishDue(reminder, today) {
  if (!hasWish(reminder)) return null;
  const from = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - DAYS_AFTER,
  );
  const date = nextReminderDate(reminder, from);
  if (!date) return null;
  const days = daysUntil(date, today);
  if (days > DAYS_BEFORE) return null;
  return { date, days, sent: reminder.wishDoneFor === date };
}

// Every wish that can be sent now: today, tomorrow, then the late ones, the latest
// first. Each is { r, date, days, sent }.
export function wishesDue(reminders, today) {
  const place = ({ days }) => (days >= 0 ? days : DAYS_BEFORE - days);
  return reminders
    .map((r) => ({ r, ...wishDue(r, today) }))
    .filter(({ date }) => date)
    .sort((a, b) => place(a) - place(b));
}

// "Birthday", "Star birthday" or "Anniversary"
export function occasionName({ type, occasion }) {
  if (type === "tamil") return "Star birthday";
  return occasion === "anniversary" ? "Anniversary" : "Birthday";
}

// "is tomorrow", "is today", "was yesterday" or "was 2 days ago"
export function whenItIs(days) {
  if (days === 1) return "is tomorrow";
  if (days === 0) return "is today";
  return days === -1 ? "was yesterday" : `was ${-days} days ago`;
}
