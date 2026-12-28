// The Tamil date and star of a day, and full English dates. Run with: npm test
import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import process from "node:process";
import { TAMIL_MONTHS } from "../src/data/tamilMonths.js";
import { fullDate } from "../src/utils/fullDate.js";
import { findStarDates, starOfDay, tamilDateOf } from "../src/utils/starDate.js";
import { describeTamilDay, tamilDay } from "../src/utils/tamilDay.js";

const deviceZone = process.env.TZ;
afterEach(() => {
  if (deviceZone === undefined) delete process.env.TZ;
  else process.env.TZ = deviceZone;
});

const DATES = [
  ["2026-12-01", "Karthigai", 15],
  ["2026-12-15", "Karthigai", 29],
  ["2026-12-16", "Margazhi", 1],
  ["2026-12-27", "Margazhi", 12],
  ["2026-12-31", "Margazhi", 16],
  ["2027-01-01", "Margazhi", 17],
  ["2027-01-14", "Margazhi", 30],
  ["2027-01-15", "Thai", 1],
];
const everyDay = (from, to) => {
  const days = [];
  for (let t = Date.parse(from); t < Date.parse(to); t += 86400000) {
    days.push(new Date(t).toISOString().slice(0, 10));
  }
  return days;
};

describe("Tamil date of a day", () => {
  // In a new process each, so that nothing worked out in one zone is reused.
  for (const zone of ["Asia/Kolkata", "America/New_York", "America/Los_Angeles"]) {
    test(`is right on a device in ${zone}`, () => {
      const code = `
        const { starOfDay, tamilDateOf } = await import(${JSON.stringify(
          new URL("../src/utils/starDate.js", import.meta.url).href,
        )});
        const dates = ${JSON.stringify(DATES.map(([iso]) => iso))};
        console.log(JSON.stringify([
          new Date(2027, 0, 1).getTimezoneOffset(),
          dates.map((iso) => [iso, tamilDateOf(iso).month, tamilDateOf(iso).day]),
          starOfDay("2026-12-27"),
        ]));`;
      const [offset, dates, star] = JSON.parse(
        execFileSync(process.execPath, ["--input-type=module", "-e", code], {
          env: { ...process.env, TZ: zone },
          encoding: "utf8",
        }),
      );
      assert.equal(offset < 0, zone === "Asia/Kolkata", "the zone was used");
      assert.deepEqual(dates, DATES);
      assert.equal(star, "Ayilyam");
    });
  }

  test("goes up by one each day, through all 12 months in order", () => {
    const names = TAMIL_MONTHS.map((m) => m.tamil);
    let before = tamilDateOf("2025-12-31");
    for (const iso of everyDay("2026-01-01", "2030-01-01")) {
      const now = tamilDateOf(iso);
      if (now.day === 1) {
        assert.ok(before.day >= 29 && before.day <= 32, iso);
        assert.equal(now.month, names[(names.indexOf(before.month) + 1) % 12], iso);
      } else {
        assert.deepEqual(now, { month: before.month, day: before.day + 1 }, iso);
      }
      before = now;
    }
  });

  test("agrees with the star birthdays", () => {
    // Aani + Visakam 2026 was checked against Drik Panchang.
    assert.equal(tamilDateOf("2026-06-26").month, "Aani");
    assert.equal(starOfDay("2026-06-26"), "Visakam");
    for (const { tamil } of TAMIL_MONTHS) {
      for (const iso of findStarDates(tamil, "Rohini", 2027)) {
        assert.equal(tamilDateOf(iso).month, tamil, iso);
      }
    }
  });
});

test("the words for a day are the same on the calendar and the home page", () => {
  assert.deepEqual(tamilDay("2026-12-28"), {
    date: "மார்கழி 13",
    star: "மகம்",
    inEnglish: "Margazhi 13, Magham star",
  });
  assert.equal(describeTamilDay("2026-12-28"), "மார்கழி 13 · மகம்");
  assert.equal(describeTamilDay("2026-12-27"), "மார்கழி 12 · ஆயில்யம்");
});

test("a full date is written one way", () => {
  assert.equal(fullDate(new Date(2026, 11, 27)), "Sunday, 27 December 2026");
  assert.equal(fullDate(new Date(2027, 0, 1)), "Friday, 1 January 2027");
});

test("the installed app is not held upright", async () => {
  const manifest = JSON.parse(await readFile("public/manifest.json", "utf8"));
  assert.equal("orientation" in manifest, false);
});
