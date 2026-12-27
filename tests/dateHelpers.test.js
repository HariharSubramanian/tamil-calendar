// Date rules not covered in reminderDates.test.js. Run with: npm test
import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import { nakshatraNames } from "@ishubhamx/panchangam-js";
import { NAKSHATRAS } from "../src/data/nakshatras.js";
import { buildOccurrences } from "../src/utils/buildOccurrences.js";
import {
  daysInMonth,
  daysUntil,
  nextReminderDate,
  parseIso,
  remindersForMonth,
  toIso,
  upcomingDates,
  yearsAt,
} from "../src/utils/reminderDates.js";
import { findStarDates } from "../src/utils/starDate.js";

const birthday = (day, month, year = null) => ({ type: "dob", day, month, year });
const deviceZone = process.env.TZ;

afterEach(() => {
  if (deviceZone === undefined) delete process.env.TZ;
  else process.env.TZ = deviceZone;
});

describe("Date helpers", () => {
  test("a date turned into text and back is the same day", () => {
    for (const iso of ["2027-01-01", "2028-02-29", "2027-12-31"]) {
      assert.equal(toIso(parseIso(iso)), iso);
    }
  });

  test("the length of February follows the leap year rule", () => {
    assert.equal(daysInMonth(2027, 2), 28);
    assert.equal(daysInMonth(2028, 2), 29);
    assert.equal(daysInMonth(2000, 2), 29);
    assert.equal(daysInMonth(2100, 2), 28);
  });

  test("the countdown is right at any time of day, and across a clock change", () => {
    assert.equal(daysUntil("2027-01-15", new Date(2027, 0, 14, 23, 59)), 1);
    assert.equal(daysUntil("2027-01-15", new Date(2027, 0, 15, 23, 59)), 0);
    process.env.TZ = "Europe/London"; // clocks go forward on 28 March 2027
    assert.equal(daysUntil("2027-03-29", new Date(2027, 2, 27)), 2);
  });
});

describe("Upcoming dates", () => {
  test("a birthday counts today, then moves to next year", () => {
    const amma = birthday(15, 1);
    assert.equal(nextReminderDate(amma, new Date(2027, 0, 15)), "2027-01-15");
    assert.equal(nextReminderDate(amma, new Date(2027, 0, 16)), "2028-01-15");
  });

  test("the dates come in order, as many as asked for", () => {
    assert.deepEqual(upcomingDates(birthday(5, 3), 3, new Date(2027, 5, 1)), [
      "2028-03-05",
      "2029-03-05",
      "2030-03-05",
    ]);
  });

  test("29 February gets five leap-year dates, even past the year 2100", () => {
    assert.deepEqual(buildOccurrences(birthday(29, 2), 5, new Date(2090, 0, 1)), [
      "2092-02-29",
      "2096-02-29",
      "2104-02-29",
      "2108-02-29",
      "2112-02-29",
    ]);
  });

  test("a date that never happens gives nothing, not an error", () => {
    const now = new Date(2027, 0, 1);
    assert.equal(nextReminderDate(birthday(31, 4), now), null);
    assert.deepEqual(buildOccurrences(birthday(31, 4), 5, now), []);
    assert.deepEqual(buildOccurrences({ type: "other" }, 5, now), []);
    assert.deepEqual(buildOccurrences(null), []);
  });
});

describe("Calendar month", () => {
  test("two reminders on one day are both there, and other months are not", () => {
    const amma = birthday(15, 1);
    const appa = birthday(15, 1);
    const akka = birthday(15, 2);
    assert.deepEqual(remindersForMonth([amma, appa, akka], 2027, 0), {
      15: [amma, appa],
    });
  });

  test("a star birthday never shows an age", () => {
    assert.equal(yearsAt({ type: "tamil", year: 1990 }, 2027), null);
  });
});

describe("Star names", () => {
  test("all 27 stars are known to the calendar library, in the same order", () => {
    assert.deepEqual(
      NAKSHATRAS.map((n) => n.sanskrit),
      [...nakshatraNames].slice(0, 27),
    );
  });

  test("an unknown month or star gives no dates", () => {
    assert.deepEqual(findStarDates("Aani", "Nobody", 2027), []);
    assert.deepEqual(findStarDates("Nomonth", "Visakam", 2027), []);
  });
});
