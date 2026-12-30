// ===========================================================================
// src/utils/savedWish.js
// LOGIC ONLY — whether a reminder has a wish, and in which of its two fields: `wish`,
// which anybody who sees the database can read, or `wishHidden`, which is locked.
//
// If both hold a wish, the readable one counts. Only a page left open since before
// v1.6.2 can cause that, and then the readable one is newer.
// ===========================================================================

// Needs no key, so the calendar and the Reminders page never ask for one.
export const hasWish = ({ wish, wishHidden }) => Boolean(wish || wishHidden);

// The locked wish that has to be opened before it can be shown, or null.
export const wishToOpen = ({ wish, wishHidden }) =>
  wish ? null : (wishHidden ?? null);

export const isSameWish = (a, b) =>
  a.by === b.by && a.phone === b.phone && a.text === b.text;
