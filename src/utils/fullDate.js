// ===========================================================================
// src/utils/fullDate.js
// "Sunday, 27 December 2026". Built here and not by the browser, because
// browsers differ: some leave out the comma.
// ===========================================================================

export const DAYS_EN = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const MONTHS_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// "Sunday, 27 December"
export function dateWithoutYear(date) {
  return `${DAYS_EN[date.getDay()]}, ${date.getDate()} ${MONTHS_EN[date.getMonth()]}`;
}

export function fullDate(date) {
  return `${dateWithoutYear(date)} ${date.getFullYear()}`;
}
