// The new way: which reminders go into an email, and who is on the new way.
// Run with: npm test
import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import * as plan from "../functions/emailPlan.js";
import { brevoAddress } from "../functions/brevo.js";
import { readEmailWay } from "../functions/emailWay.js";
import { buildOccurrences } from "../src/utils/buildOccurrences.js";
import {
  EARLY_CHOICES,
  earlyDateInWords,
  nextEarlyEmail,
  readEarlyDays,
} from "../src/utils/earlyEmail.js";
import { parseIso, toIso } from "../src/utils/reminderDates.js";

const { addDays, chooseEmails, datesToSearch, missedDays, withoutOld } = plan;
const TODAY = "2027-01-15";
const deviceZone = process.env.TZ;
afterEach(() => {
  if (deviceZone === undefined) delete process.env.TZ;
  else process.env.TZ = deviceZone;
});

const reminder = (id, occurrences, more = {}) => ({ id, data: { occurrences, ...more } });
// What is chosen, in short: ["amma day 0"].
const chosen = (reminders, more = {}) =>
  chooseEmails({ today: TODAY, missed: 0, reminders, sent: {}, ...more }).map(
    ({ key, id, days }) => `${id} ${key.split("_").at(-1)} ${days}`,
  );

describe("on the day", () => {
  test("today only, and not when email is off", () => {
    assert.deepEqual(
      chosen([
        reminder("today", [TODAY, "2028-01-15"]),
        reminder("on", [TODAY], { emailMe: true }),
        reminder("off", [TODAY], { emailMe: false, earlyDays: 7 }),
        reminder("other", ["2027-01-14", "2027-01-16"]),
      ]),
      ["today day 0", "on day 0"],
    );
  });

  test("not again, by either way's record", () => {
    const amma = [reminder("amma", [TODAY])];
    for (const state of ["sent", "sending"]) {
      assert.deepEqual(chosen(amma, { sent: { [`${TODAY}_amma_day`]: { state } } }), []);
    }
    assert.deepEqual(chosen(amma, { lastNotified: { date: TODAY, sentIds: ["amma"] } }), []);
    assert.deepEqual(chosen(amma, { allSentOn: TODAY }), []);
    const others = [
      { lastNotified: { date: "2027-01-14", sentIds: ["amma"] } },
      { lastNotified: { date: TODAY, sentIds: ["appa"] } },
      { lastNotified: { date: TODAY } },
      { allSentOn: "2027-01-14" },
      { sent: { "2026-01-15_amma_day": { state: "sent" } } },
    ];
    for (const other of others) assert.deepEqual(chosen(amma, other), ["amma day 0"]);
  });
});

describe("early emails", () => {
  test("each of the five choices comes on its own day, once", () => {
    for (const earlyDays of [1, 3, 7, 14, 30]) {
      const date = "2027-03-02";
      const amma = [reminder("amma", [date], { earlyDays })];
      const days = [];
      for (let today = "2027-01-01"; today < date; today = addDays(today, 1)) {
        if (chosen(amma, { today }).length > 0) days.push(today);
      }
      assert.deepEqual(days, [addDays(date, -earlyDays)]);
    }
  });

  test("missing, null or anything else means off", () => {
    const soon = plan.EARLY_CHOICES.map((days) => addDays(TODAY, days)).concat(addDays(TODAY, 2));
    for (const earlyDays of [undefined, null, 0, 2, -1, "7", true, [7], NaN]) {
      assert.deepEqual(chosen([reminder("amma", soon, { earlyDays })]), []);
    }
  });

  test("across new year, and for 29 February", () => {
    const early = (date, earlyDays, today) =>
      chosen([reminder("amma", [date], { earlyDays })], { today });
    assert.deepEqual(early("2027-01-05", 7, "2026-12-29"), ["amma early7 7"]);
    assert.deepEqual(early("2027-01-05", 30, "2026-12-06"), ["amma early30 30"]);
    assert.deepEqual(early("2028-02-29", 30, "2028-01-30"), ["amma early30 30"]);
    assert.deepEqual(early("2028-03-01", 1, "2028-02-29"), ["amma early1 1"]);
    assert.deepEqual(early("2027-03-01", 1, "2027-02-28"), ["amma early1 1"]);
  });

  test("a missed one is sent up to 3 days late, with the true number of days", () => {
    const amma = [reminder("amma", ["2027-01-22"], { earlyDays: 7 })];
    const late = (checkedTo, today) =>
      chosen(amma, { today, missed: missedDays(checkedTo, today) });
    assert.deepEqual(late("2027-01-14", "2027-01-16"), ["amma early7 6"]);
    assert.deepEqual(late("2027-01-14", "2027-01-18"), ["amma early7 4"]);
    assert.deepEqual(late("2027-01-14", "2027-01-19"), []);
    assert.deepEqual(late("2027-01-15", "2027-01-16"), []);
  });

  test("a late one never comes on the day itself, or beside another early one", () => {
    const today = { today: TODAY, missed: 3 };
    assert.deepEqual(chosen([reminder("a", [TODAY], { earlyDays: 1 })], today), ["a day 0"]);
    const amma = [reminder("amma", ["2027-01-20"], { earlyDays: 7 })];
    assert.deepEqual(chosen(amma, today), ["amma early7 5"]);
    const sent = { "2027-01-20_amma_early14": { state: "sent" } };
    assert.deepEqual(chosen(amma, { ...today, sent }), []);
  });

  test("only the first of both star dates gets one", () => {
    const both = (dates) => [
      reminder("paati", dates, { type: "tamil", starRepeat: "both", earlyDays: 7 }),
    ];
    const [first, second] = ["2027-01-22", "2027-02-18"];
    const on11Feb = { today: "2027-02-11" };
    assert.deepEqual(chosen(both([first, second])), ["paati early7 7"]);
    assert.deepEqual(chosen(both([first, second]), on11Feb), []);
    // The first date is no longer saved, but was emailed, by the new or the old way.
    const byNew = { sent: { [`${first}_paati_day`]: { state: "sent" } } };
    const byOld = { lastNotified: { date: first, sentIds: ["paati"] } };
    assert.deepEqual(chosen(both([second]), { ...on11Feb, ...byNew }), []);
    assert.deepEqual(chosen(both([second]), { ...on11Feb, ...byOld }), []);
    assert.deepEqual(chosen(both([second]), on11Feb), ["paati early7 7"]);
    // Somebody else's, and last year's, don't count.
    const other = { sent: { [`${first}_paati_2_day`]: {}, "2026-02-01_paati_day": {} } };
    assert.deepEqual(chosen(both([second]), { ...on11Feb, ...other }), ["paati early7 7"]);
    // "First" and "second" have only one date.
    const one = reminder("paati", [second], { starRepeat: "second", earlyDays: 7 });
    assert.deepEqual(chosen([one], on11Feb), ["paati early7 7"]);
  });

  test("today's and early ones are chosen together", () => {
    assert.deepEqual(
      chosen([
        reminder("appa", ["2027-01-22"], { earlyDays: 7 }),
        reminder("amma", [TODAY], { earlyDays: 30 }),
      ]),
      ["appa early7 7", "amma day 0"],
    );
  });
});

test("bad data is left out", () => {
  const bad = [undefined, null, "2027-01-15", {}, [null, 5, {}]].map((dates, i) =>
    reminder(`bad${i}`, dates, { earlyDays: 7, starRepeat: "both" }),
  );
  assert.deepEqual(chosen([...bad, reminder("good", [TODAY])]), ["good day 0"]);
});

test("missed days are counted from the last finished day, and are 3 at most", () => {
  const cases = { "2027-01-15": 0, "2027-01-14": 0, "2027-01-13": 1, "2027-01-11": 3 };
  Object.assign(cases, { "2026-01-01": 3, "2027-02-01": 0, nonsense: 0, "": 0 });
  for (const [checkedTo, missed] of Object.entries(cases)) {
    assert.equal(missedDays(checkedTo, TODAY), missed, checkedTo);
  }
  assert.equal(missedDays(undefined, TODAY), 0);
});

test("the search has every date once, and not more than Firestore allows", () => {
  assert.equal(datesToSearch(TODAY, 0).length, 6);
  const most = datesToSearch(TODAY, 3);
  assert.equal(new Set(most).size, most.length);
  assert.ok(most.length <= 30);
  for (const days of [0, 1, 4, 7, 11, 14, 27, 30]) assert.ok(most.includes(addDays(TODAY, days)));
});

test("old entries are removed after 45 days", () => {
  const kept = { "2026-12-01_a_day": 1, "2027-02-14_a_early30": 1 };
  assert.deepEqual(withoutOld({ ...kept, "2026-11-30_a_day": 1 }, TODAY), kept);
});

describe("the form and the function agree", () => {
  test("on the choices", () => {
    assert.deepEqual(EARLY_CHOICES.map(([days]) => days), plan.EARLY_CHOICES);
    for (const days of plan.EARLY_CHOICES) assert.equal(readEarlyDays(days), days);
    for (const odd of [undefined, null, 0, 2, "7"]) assert.equal(readEarlyDays(odd), null);
  });

  const reminders = {
    birthday: { type: "dob", occasion: "birthday", day: 5, month: 1 },
    "29 February": { type: "dob", occasion: "birthday", day: 29, month: 2 },
    "a star, second date": { type: "tamil", tamilMonth: "Margazhi", tamilStar: "Visakam" },
    "a star, both dates": { type: "tamil", tamilMonth: "Margazhi", tamilStar: "Visakam", starRepeat: "both" },
    "a star with two dates, both": { type: "tamil", tamilMonth: "Aani", tamilStar: "Visakam", starRepeat: "both" },
  };
  for (const [name, saved] of Object.entries(reminders)) {
    for (const zone of ["Asia/Kolkata", "America/Los_Angeles", "Pacific/Auckland"]) {
      test(`on the next date: ${name}, in ${zone}`, () => {
        process.env.TZ = zone;
        for (const start of ["2026-06-01", "2026-12-06", "2027-01-15"]) {
          for (const earlyDays of plan.EARLY_CHOICES) {
            const from = parseIso(start);
            const answer = nextEarlyEmail(saved, earlyDays, from);
            const all = [reminder("x", buildOccurrences(saved, 5, from), { ...saved, earlyDays })];
            const emails = []; // of every day from then on
            for (let today = start; emails.length < 2 && today < "2032-04-01"; today = addDays(today, 1)) {
              const [one] = chosen(all, { today });
              if (one) emails.push({ kind: one.includes("early") ? "early" : "day", today });
            }
            if (answer.tooLate) assert.equal(emails[0].kind, "day", `${start} ${earlyDays}`);
            else assert.equal(emails.find((e) => e.kind === "early").today, answer.date, `${start} ${earlyDays}`);
          }
        }
      });
    }
  }
});

describe("the next early email on the form", () => {
  const birthday = { type: "dob", occasion: "birthday", day: 22, month: 1 };
  const next = (day, days, more) => nextEarlyEmail({ ...birthday, ...more }, days, parseIso(day));

  test("is the date, also when it is today, or it is too late", () => {
    assert.deepEqual(next("2027-01-10", 7), { date: "2027-01-15" });
    assert.deepEqual(next("2027-01-15", 7), { date: "2027-01-15" });
    assert.deepEqual(next("2027-01-16", 7), { tooLate: true });
    assert.deepEqual(next("2027-01-22", 1), { tooLate: true });
    assert.deepEqual(next("2027-01-23", 30), { date: "2027-12-23" });
    assert.equal(next("2027-01-10", 7, { day: 31, month: 4 }), null);
    assert.equal(next("2027-01-10", 7, { day: 0 }), null);
  });

  test("between both star dates, it is for next year's first", () => {
    const paati = { type: "tamil", tamilMonth: "Aani", tamilStar: "Visakam", starRepeat: "both" };
    const year = [2026, 2027, 2028, 2029].find(
      (y) => buildOccurrences(paati, 2, new Date(y, 0, 1))[1].startsWith(`${y}`),
    );
    const [first, , after] = buildOccurrences(paati, 3, new Date(year, 0, 1));
    const { date } = nextEarlyEmail(paati, 1, parseIso(addDays(first, 1)));
    assert.equal(date, addDays(after, -1));
  });

  test("has the year only when it is another one", () => {
    const today = parseIso("2026-12-01");
    assert.equal(earlyDateInWords("2026-12-09", today), "Wednesday, 9 December");
    assert.equal(earlyDateInWords("2027-01-08", today), "Friday, 8 January 2027");
    assert.equal(toIso(today), "2026-12-01");
  });
});

describe("who is on the new way", () => {
  const ID = "AbCdEfGhIjKlMnOpQrStUvWxYz12";
  test("nobody, one user or everyone", () => {
    assert.equal(readEmailWay("").anybody, false);
    assert.equal(readEmailWay("").isDirect(ID), false);
    assert.equal(readEmailWay("").isMistake, undefined);
    assert.equal(readEmailWay("all").isDirect(ID), true);
    const one = readEmailWay(ID);
    assert.deepEqual([one.isDirect(ID), one.isDirect(ID.toLowerCase())], [true, false]);
  });

  test("anything else is a mistake, and means nobody", () => {
    for (const odd of ["All", "none", " all", "me@example.com", `${ID},${ID}`, ID.slice(1), undefined]) {
      const way = readEmailWay(odd);
      assert.deepEqual([way.isMistake, way.anybody, way.isDirect(ID)], [true, false, false]);
    }
  });
});

test("an emulator never gets the real Brevo, and the live function never a fake one", () => {
  const real = "https://api.brevo.com/v3";
  const fake = "http://127.0.0.1:5555";
  assert.equal(brevoAddress({}), real);
  assert.equal(brevoAddress({ FAKE_BREVO: fake, GCLOUD_PROJECT: "tamil-calendar-b4044" }), real);
  for (const emulator of [
    { FUNCTIONS_EMULATOR: "true" },
    { FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" },
    { FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099" },
    { GCLOUD_PROJECT: "demo-ninaivootal" },
  ]) {
    assert.equal(brevoAddress({ ...emulator, FAKE_BREVO: fake }), fake);
    for (const other of [undefined, "", real, "http://example.com:80"]) {
      assert.throws(() => brevoAddress({ ...emulator, FAKE_BREVO: other }));
    }
  }
});
