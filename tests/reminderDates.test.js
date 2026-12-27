// Date rules for reminders. Run with: npm test
import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import { NAKSHATRAS } from "../src/data/nakshatras.js";
import { TAMIL_MONTHS } from "../src/data/tamilMonths.js";
import { findStarDates } from "../src/utils/starDate.js";
import {
  daysUntil,
  isFutureBirthYear,
  isValidDayMonth,
  nextReminderDate,
  reminderDatesInYear,
  remindersForMonth,
  yearsAt,
} from "../src/utils/reminderDates.js";
import {
  buildOccurrences,
  correctedOccurrences,
} from "../src/utils/buildOccurrences.js";

const star = (tamilMonth, tamilStar, more = {}) => ({
  type: "tamil",
  tamilMonth,
  tamilStar,
  ...more,
});
const birthday = (day, month, year = null) => ({
  type: "dob",
  day,
  month,
  year,
});
const JANUARY = 0;
const deviceZone = process.env.TZ;

afterEach(() => {
  if (deviceZone === undefined) delete process.env.TZ;
  else process.env.TZ = deviceZone;
});

describe("Tamil star dates", () => {
  test("match dates checked against published calendars", () => {
    assert.deepEqual(findStarDates("Aani", "Visakam", 2026), ["2026-06-26"]);
  });

  test("every month and star has one or two dates, inside a normal range", () => {
    for (const month of TAMIL_MONTHS) {
      for (const { tamil } of NAKSHATRAS) {
        const { length } = findStarDates(month.tamil, tamil, 2027);
        assert.ok(length === 1 || length === 2, `${month.tamil} ${tamil}`);
      }
    }
  });

  test("a Margazhi birthday in January shows in that January", () => {
    const paati = star("Margazhi", "Visakam");
    const newYear = new Date(2027, 0, 1);
    assert.deepEqual(reminderDatesInYear(paati, 2027), [
      "2027-01-03",
      "2027-12-24",
    ]);
    assert.deepEqual(remindersForMonth([paati], 2027, JANUARY), { 3: [paati] });
    assert.equal(daysUntil(nextReminderDate(paati, newYear), newYear), 2);
    assert.equal(buildOccurrences(paati, 5, newYear)[0], "2027-01-03");
  });

  test("a star that misses sunrise uses the day it begins", () => {
    assert.deepEqual(findStarDates("Thai", "Ayilyam", 2027), ["2027-01-23"]);
    assert.deepEqual(findStarDates("Margazhi", "Mrigashirsham", 2026), [
      "2026-12-23",
    ]);
  });

  test("dates stay inside the Tamil month", () => {
    // Thai 2027 starts on 15 January: the Sun enters Capricorn after sunset on
    // the 14th.
    assert.deepEqual(findStarDates("Thai", "Uthirattathi", 2027), [
      "2027-02-10",
    ]);
    // 14 April 2026 is Chithirai 1, so it can't be a Panguni date.
    assert.ok(
      !findStarDates("Panguni", "Sathayam", 2026).includes("2026-04-14"),
    );
  });

  test("a star that comes twice follows the chosen option", () => {
    const in2027 = (starRepeat) =>
      reminderDatesInYear(star("Aani", "Visakam", { starRepeat }), 2027);
    assert.deepEqual(in2027("first"), ["2027-06-16"]);
    assert.deepEqual(in2027("second"), ["2027-07-13"]);
    assert.deepEqual(in2027("both"), ["2027-06-16", "2027-07-13"]);
    // Reminders saved before the option existed.
    assert.deepEqual(in2027(undefined), ["2027-07-13"]);
  });

  test("a star that began in the previous Tamil month isn't counted again", () => {
    // Moolam is there at sunrise on 16 July (the last day of Aani) and 17 July
    // (Aadi 1). Only the 16th counts, and it belongs to Aani.
    assert.deepEqual(findStarDates("Aani", "Moolam", 2027), [
      "2027-06-19",
      "2027-07-16",
    ]);
    assert.deepEqual(findStarDates("Aadi", "Moolam", 2027), ["2027-08-13"]);
  });

  test("a pair split by the new year is still one pair", () => {
    const choose = (starRepeat) =>
      buildOccurrences(
        star("Margazhi", "Sathayam", { starRepeat }),
        2,
        new Date(2026, 11, 1),
      );
    assert.deepEqual(choose("first"), ["2026-12-16", "2028-01-02"]);
    assert.deepEqual(choose("second"), ["2027-01-12", "2028-01-02"]);
    assert.deepEqual(choose("both"), ["2026-12-16", "2027-01-12"]);
  });
});

describe("English dates", () => {
  test("dates that don't exist are recognised", () => {
    assert.equal(isValidDayMonth(31, 4), false);
    assert.equal(isValidDayMonth(30, 2), false);
    assert.equal(isValidDayMonth(29, 2), true);
    assert.equal(isValidDayMonth(31, 5), true);
    assert.equal(nextReminderDate(birthday(31, 4)), null);
    assert.deepEqual(buildOccurrences(birthday(31, 4)), []);
  });

  test("29 February appears only in leap years", () => {
    const leap = birthday(29, 2, 1992);
    assert.deepEqual(reminderDatesInYear(leap, 2027), []);
    assert.deepEqual(reminderDatesInYear(leap, 2028), ["2028-02-29"]);
    assert.deepEqual(buildOccurrences(leap, 3, new Date(2026, 11, 26)), [
      "2028-02-29",
      "2032-02-29",
      "2036-02-29",
    ]);
    // 2100 is not a leap year, so the gap is 8 years.
    assert.equal(nextReminderDate(leap, new Date(2096, 2, 1)), "2104-02-29");
    assert.equal(yearsAt(leap, 2028), 36);
  });

  test("the age is for the date shown, and never zero or negative", () => {
    assert.equal(yearsAt(birthday(15, 1, 1965), 2027), 62);
    assert.equal(yearsAt(birthday(15, 1, 2027), 2027), null);
    assert.equal(yearsAt(birthday(15, 1, 2050), 2027), null);
    assert.equal(yearsAt(birthday(15, 1), 2027), null);
  });

  test("no age comes from a year the form would refuse", () => {
    const today = new Date(2027, 0, 11);
    const wedding = (year) => ({ ...birthday(15, 1, year), occasion: "anniversary" });
    const age = (reminder, year = 2027) => yearsAt(reminder, year, today);
    assert.equal(age(birthday(15, 1, 90)), null);
    assert.equal(age(wedding(90)), null);
    assert.equal(age(birthday(15, 1, 999)), null);
    assert.equal(age(birthday(15, 1, 1990.5)), null);
    assert.equal(age(birthday(29, 2, 1990), 2028), null); // no such day in 1990
    assert.equal(age(birthday(15, 1, 2030), 2040), null); // not born yet
    // Years the form accepts still count.
    assert.equal(age(birthday(15, 1, 1000)), 1027);
    assert.equal(age(birthday(15, 1, 1990)), 37);
    assert.equal(age(wedding(2010)), 17);
    assert.equal(age(wedding(2030), 2040), 10); // a planned wedding
    assert.equal(age(birthday(29, 2, 1992), 2028), 36);
  });

  test("a future year is refused for a birthday but not an anniversary", () => {
    const today = new Date(2026, 11, 26);
    const isFuture = (occasion, year) =>
      isFutureBirthYear({ occasion, year }, today);
    assert.equal(isFuture("birthday", 2027), true);
    assert.equal(isFuture("birthday", 2026), false);
    assert.equal(isFuture("anniversary", 2027), false);
  });
});

describe("Stored email dates", () => {
  const today = new Date(2027, 0, 1);
  const paati = star("Margazhi", "Visakam");
  const correct = buildOccurrences(paati, 5, today);

  test("a wrong list is replaced even when it has plenty of dates", () => {
    const occurrences = correct.slice(1); // lacks 3 January 2027
    assert.deepEqual(
      correctedOccurrences({ ...paati, occurrences }, today),
      correct,
    );
  });

  test("a correct list is left alone, even after a date has passed", () => {
    const withPast = ["2025-12-17", ...correct.slice(0, 4)];
    assert.equal(
      correctedOccurrences({ ...paati, occurrences: withPast }, today),
      null,
    );
  });

  test("a missing or short list is filled", () => {
    assert.deepEqual(correctedOccurrences(paati, today), correct);
    assert.deepEqual(
      correctedOccurrences(
        { ...paati, occurrences: correct.slice(0, 2) },
        today,
      ),
      correct,
    );
  });
});

describe("Other time zones", () => {
  const zones = [
    "Asia/Kolkata",
    "America/New_York",
    "Europe/London",
    "Australia/Sydney",
    "Pacific/Kiritimati",
  ];
  for (const zone of zones) {
    test(zone, async () => {
      process.env.TZ = zone;
      // A fresh copy of the module, so nothing is remembered from another zone.
      const fresh = await import(`../src/utils/starDate.js?zone=${zone}`);
      assert.deepEqual(fresh.findStarDates("Maasi", "Kettai", 2026), [
        "2026-03-11",
      ]);
      assert.deepEqual(fresh.findStarDates("Thai", "Uthirattathi", 2027), [
        "2027-02-10",
      ]);

      const amma = birthday(15, 1);
      assert.deepEqual(remindersForMonth([amma], 2027, JANUARY), {
        15: [amma],
      });
      assert.equal(daysUntil("2027-01-15", new Date(2027, 0, 15, 9)), 0);
      assert.equal(daysUntil("2027-01-15", new Date(2027, 0, 14, 23)), 1);
      // Across a daylight-saving change.
      assert.equal(daysUntil("2027-07-01", new Date(2027, 0, 1)), 181);
    });
  }
});
