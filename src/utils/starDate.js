// ===========================================================================
// src/utils/starDate.js
// LOGIC ONLY — works out star-birthday dates.
// Imports names from the data layer; contains no name definitions or UI.
//
// Every date here is a Chennai calendar day written as "YYYY-MM-DD", never the
// device's local day. That is what keeps star dates the same on every device,
// whatever time zone it is in.
//
// Checked against Drik Panchang: Aani + Visakam 2026 -> 26 June 2026, and
// Thai 1 in 2027 -> 15 January 2027.
// ===========================================================================

import {
  Observer,
  findSankrantisInRange,
  getAyanamsa,
  getNakshatra,
  getPlanetaryPosition,
  getSunrise,
  getSunset,
  nakshatraNames,
} from "@ishubhamx/panchangam-js";
import { NAKSHATRAS, NAK_TAMIL_TO_SANSKRIT } from "../data/nakshatras.js";
import { MONTH_TAMIL_TO_RASHI, TAMIL_MONTHS } from "../data/tamilMonths.js";

// Star birthdays are anchored to Chennai sunrise, in Indian time (UTC+5:30).
const CHENNAI = new Observer(13.0827, 80.2707, 0);
const IST_MINUTES = 330;
const CHENNAI_DAY = { timezoneOffset: IST_MINUTES };
const ONE_DAY_MS = 86400000;
const STAR_COUNT = 27;

// ---------------------------------------------------------------------------
// Chennai calendar days as "YYYY-MM-DD" strings
// ---------------------------------------------------------------------------
function addDays(iso, count) {
  return new Date(Date.parse(iso) + count * ONE_DAY_MS)
    .toISOString()
    .slice(0, 10);
}

function chennaiDay(instant) {
  return new Date(instant.getTime() + IST_MINUTES * 60000)
    .toISOString()
    .slice(0, 10);
}

function chennaiNoon(iso) {
  return new Date(`${iso}T06:30:00Z`);
}

// ---------------------------------------------------------------------------
// Star at sunrise
// ---------------------------------------------------------------------------
const sunriseStars = new Map(); // "YYYY-MM-DD" -> star number, 0–26

function starAtSunrise(iso) {
  if (!sunriseStars.has(iso)) {
    const sunrise = getSunrise(chennaiNoon(iso), CHENNAI, CHENNAI_DAY);
    const moon = getPlanetaryPosition("Moon", sunrise, getAyanamsa(sunrise));
    sunriseStars.set(iso, getNakshatra(moon.longitude));
  }
  return sunriseStars.get(iso);
}

// ---------------------------------------------------------------------------
// Tamil month boundaries
// ---------------------------------------------------------------------------

// The first day of a Tamil month, from the moment the Sun enters its sign
// (sankranti). In Tamil Nadu, a sankranti after sunset starts the month on the
// next day.
function firstDayOfMonth(sankranti) {
  const day = chennaiDay(sankranti);
  const sunset = getSunset(chennaiNoon(day), CHENNAI, CHENNAI_DAY);
  return sankranti <= sunset ? day : addDays(day, 1);
}

// First and last day of the Tamil month that STARTS in `year`. Margazhi starts
// in December and ends in January of the following year.
function tamilMonthRange(tamilMonth, year) {
  const rashi = MONTH_TAMIL_TO_RASHI[tamilMonth];
  if (rashi === undefined) return null;

  // Wide enough to hold this month's sankranti and the next one.
  const sankrantis = findSankrantisInRange(
    new Date(`${year}-01-01`),
    new Date(`${year + 1}-02-01`),
    0, // unused: the library works out the ayanamsa itself
  );
  const start = sankrantis.findIndex((s) => s.rashi === rashi);
  if (start === -1 || !sankrantis[start + 1]) return null;

  return {
    first: firstDayOfMonth(sankrantis[start].exactTime),
    last: addDays(firstDayOfMonth(sankrantis[start + 1].exactTime), -1),
  };
}

// ---------------------------------------------------------------------------
// MAIN
// ---------------------------------------------------------------------------
const starDates = new Map(); // "month|star|year" -> array of "YYYY-MM-DD"

// The star-birthday date(s) in the Tamil month that starts in `startYear`,
// earliest first. Usually one date. Two when the star comes round again before
// the month ends (about 27 days later). Empty if the names aren't recognised.
//
//   - The star present at sunrise rules the day.
//   - If it is present at sunrise two mornings running, the first one counts,
//     even when that was the last day of the previous Tamil month.
//   - If it never reaches a sunrise that month (it begins after one sunrise and
//     ends before the next), the day it begins is used.
export function findStarDates(tamilMonth, tamilStar, startYear) {
  const key = `${tamilMonth}|${tamilStar}|${startYear}`;
  if (starDates.has(key)) return starDates.get(key);

  const star = nakshatraNames.indexOf(NAK_TAMIL_TO_SANSKRIT[tamilStar]);
  const month = star === -1 ? null : tamilMonthRange(tamilMonth, startYear);
  if (!month) return [];

  const atSunrise = [];
  const missedSunrise = [];
  for (let day = month.first; day <= month.last; day = addDays(day, 1)) {
    const today = starAtSunrise(day);
    if (today === star) {
      if (starAtSunrise(addDays(day, -1)) !== star) atSunrise.push(day);
    } else if ((today + 1) % STAR_COUNT === star) {
      // The next star along is ours. If tomorrow's sunrise star is neither
      // today's nor ours, ours came and went between the two sunrises.
      const tomorrow = starAtSunrise(addDays(day, 1));
      if (tomorrow !== today && tomorrow !== star) missedSunrise.push(day);
    }
  }

  const dates = atSunrise.length > 0 ? atSunrise : missedSunrise;
  starDates.set(key, dates);
  return dates;
}

// ---------------------------------------------------------------------------
// The Tamil date and star of a calendar day, for the calendar
// ---------------------------------------------------------------------------
const monthStarts = new Map(); // "Margazhi|2026" -> "2026-12-16"

// The first day of the Tamil month that starts in an English month (1–12).
// Thai starts in January and Chithirai, the first in the list, in April.
function monthStartingIn(year, month) {
  const name = TAMIL_MONTHS[(month + 8) % 12].tamil;
  const key = `${name}|${year}`;
  if (!monthStarts.has(key)) {
    monthStarts.set(key, tamilMonthRange(name, year).first);
  }
  return { name, first: monthStarts.get(key) };
}

// "2026-12-27" -> { month: "Margazhi", day: 12 }. Uses the same month starts as
// the star birthdays, so the two always agree.
export function tamilDateOf(iso) {
  let [year, month] = iso.split("-").map(Number);
  let start = monthStartingIn(year, month);
  if (iso < start.first) {
    [year, month] = month === 1 ? [year - 1, 12] : [year, month - 1];
    start = monthStartingIn(year, month);
  }
  const days = Math.round((Date.parse(iso) - Date.parse(start.first)) / ONE_DAY_MS);
  return { month: start.name, day: days + 1 };
}

// "2026-12-27" -> "Ayilyam", the star at Chennai sunrise. NAKSHATRAS is in the
// library's order.
export function starOfDay(iso) {
  return NAKSHATRAS[starAtSunrise(iso)].tamil;
}
