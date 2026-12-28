// When a wish is shown: from the day before the date until 3 days after it.
import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import { NAKSHATRAS } from "../src/data/nakshatras.js";
import { TAMIL_MONTHS } from "../src/data/tamilMonths.js";
import { parseIso, reminderDatesInYear } from "../src/utils/reminderDates.js";
import {
  occasionName,
  whenItIs,
  wishDue,
  wishesDue,
} from "../src/utils/wishDates.js";

const wish = { by: "whatsapp", phone: null, text: "Hi" };
const birthday = (day, month, more) => ({ type: "dob", occasion: "birthday", day, month, wish, ...more });
const star = (tamilMonth, tamilStar, starRepeat) => ({ type: "tamil", tamilMonth, tamilStar, starRepeat, wish });

const DAY = 86400000;
// Dates counted in UTC, not with the app's own helpers.
const addDays = (iso, count) => new Date(Date.parse(iso) + count * DAY).toISOString().slice(0, 10);
const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / DAY;
const on = (reminder, iso) => wishDue(reminder, parseIso(iso));

// Every day from `first` to `last`: the wish is there exactly when it should be.
function checkEveryDay(reminder, first, last) {
  const years = [];
  for (let y = Number(first.slice(0, 4)) - 1; y <= Number(last.slice(0, 4)) + 1; y++) years.push(y);
  const dates = years.flatMap((year) => reminderDatesInYear(reminder, year));
  let shown = 0;
  for (let today = first; today <= last; today = addDays(today, 1)) {
    const expected = dates.filter((date) => {
      const days = daysBetween(today, date);
      return days >= -3 && days <= 1;
    });
    assert.ok(expected.length <= 1, `two dates near ${today}`);
    const due = on(reminder, today);
    assert.equal(due?.date, expected[0], `${JSON.stringify(reminder)} on ${today}`);
    if (due) {
      assert.equal(due.days, daysBetween(today, due.date));
      shown++;
    }
  }
  return shown;
}

const homeZone = process.env.TZ;
afterEach(() => {
  if (homeZone === undefined) delete process.env.TZ;
  else process.env.TZ = homeZone;
});

const ZONES = [
  "Asia/Kolkata",
  "Pacific/Kiritimati", // the earliest and the latest day on Earth
  "Pacific/Pago_Pago",
  "America/New_York", // clocks change
  "Africa/Cairo", // clocks change at midnight
  "Australia/Lord_Howe", // by half an hour
];

describe("which days", () => {
  for (const zone of ZONES) {
    test(`every day of three years, in ${zone}`, () => {
      process.env.TZ = zone;
      for (const reminder of [
        birthday(31, 12),
        birthday(1, 1),
        birthday(2, 1),
        birthday(1, 3),
        birthday(28, 3), // around clock changes
        birthday(24, 4),
        birthday(1, 11),
      ]) {
        assert.equal(checkEveryDay(reminder, "2027-01-10", "2030-01-09"), 15);
      }
      // Only 2028 has a 29 February.
      assert.equal(checkEveryDay(birthday(29, 2), "2027-01-10", "2030-01-09"), 5);
      checkEveryDay(star("Margazhi", "Visakam", "both"), "2026-06-01", "2029-06-01");
    });
  }

  test("across the new year", () => {
    const last = birthday(31, 12);
    assert.deepEqual(on(last, "2027-12-30"), { date: "2027-12-31", days: 1, sent: false });
    assert.deepEqual(on(last, "2028-01-03"), { date: "2027-12-31", days: -3, sent: false });
    assert.equal(on(last, "2028-01-04"), null);
    const first = birthday(1, 1);
    assert.equal(on(first, "2027-12-30"), null);
    assert.deepEqual(on(first, "2027-12-31"), { date: "2028-01-01", days: 1, sent: false });
  });

  test("29 February, in leap years only", () => {
    const leap = birthday(29, 2);
    assert.equal(on(leap, "2028-02-28").days, 1);
    assert.equal(on(leap, "2028-03-03").days, -3);
    assert.equal(on(leap, "2028-03-04"), null);
    for (const iso of ["2027-02-28", "2027-03-01"]) assert.equal(on(leap, iso), null);
  });

  test("every Tamil month and star, with both dates", () => {
    let twice = 0;
    for (const { tamil: month } of TAMIL_MONTHS) {
      for (const { tamil: name } of NAKSHATRAS) {
        const reminder = star(month, name, "both");
        const shown = checkEveryDay(reminder, "2026-06-01", "2028-05-31");
        assert.ok(shown > 0, `${month} ${name}`);
        if (shown > 10) twice++;
      }
    }
    assert.ok(twice > 0, "some stars came twice in a month");
  });
});

describe("which reminders", () => {
  test("no wish, or a date that never comes, shows nothing", () => {
    assert.equal(on(birthday(15, 1, { wish: null }), "2027-01-15"), null);
    assert.equal(on(birthday(15, 1, { wish: undefined }), "2027-01-15"), null);
    assert.equal(on(birthday(31, 4), "2027-05-01"), null);
  });

  test("sent counts for one date only", () => {
    const sent = birthday(15, 1, { wishDoneFor: "2027-01-15" });
    assert.equal(on(sent, "2027-01-15").sent, true);
    assert.equal(on(sent, "2028-01-15").sent, false);
    assert.equal(on({ ...sent, day: 16 }, "2027-01-15").sent, false);
  });

  test("today, tomorrow, then the late ones, the latest first", () => {
    const list = [12, 13, 14, 15, 16, 17, 11].map((day) => birthday(day, 1));
    const due = wishesDue([...list, birthday(15, 1, { wish: null })], parseIso("2027-01-15"));
    assert.deepEqual(due.map(({ days }) => days), [0, 1, -1, -2, -3]);
    assert.equal(due[0].r, list[3]);
  });
});

test("the words", () => {
  assert.deepEqual([1, 0, -1, -2, -3].map(whenItIs), [
    "is tomorrow",
    "is today",
    "was yesterday",
    "was 2 days ago",
    "was 3 days ago",
  ]);
  assert.equal(occasionName(birthday(1, 1)), "Birthday");
  assert.equal(occasionName({ type: "dob" }), "Birthday");
  assert.equal(occasionName(birthday(1, 1, { occasion: "anniversary" })), "Anniversary");
  assert.equal(occasionName(star("Thai", "Swathi")), "Star birthday");
});
