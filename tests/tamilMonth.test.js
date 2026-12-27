// The Tamil month name shown above the calendar. Run with: npm test
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { TAMIL_MONTHS } from "../src/data/tamilMonths.js";
import {
  getTamilMonth,
  getTamilMonthName,
  getTamilMonthNames,
} from "../src/utils/tamilDate.js";

// Thai is number 0 in tamilDate.js; Chithirai is first in tamilMonths.js.
const THAI = TAMIL_MONTHS.findIndex((m) => m.tamil === "Thai");
const inYearOrder = [...TAMIL_MONTHS.slice(THAI), ...TAMIL_MONTHS.slice(0, THAI)];
const name = (month, day, year = 2026) =>
  getTamilMonthName(new Date(year, month - 1, day));

describe("Tamil month name of a date", () => {
  test("changes on the first day of each month in the app's table", () => {
    const starts = [
      [1, 14, "Thai"],
      [2, 12, "Maasi"],
      [3, 14, "Panguni"],
      [4, 14, "Chithirai"],
      [5, 15, "Vaikasi"],
      [6, 15, "Aani"],
      [7, 17, "Aadi"],
      [8, 17, "Avani"],
      [9, 17, "Purattasi"],
      [10, 17, "Aippasi"],
      [11, 16, "Karthigai"],
      [12, 16, "Margazhi"],
    ];
    const script = (tamil) => TAMIL_MONTHS.find((m) => m.tamil === tamil).script;
    starts.forEach(([month, day, tamil], i) => {
      const before = starts.at(i - 1)[2];
      assert.equal(name(month, day), script(tamil), `${day}/${month}`);
      assert.equal(name(month, day - 1), script(before), `${day - 1}/${month}`);
    });
  });

  test("Margazhi carries on into January", () => {
    assert.equal(name(12, 31), "மார்கழி");
    assert.equal(name(1, 1), "மார்கழி");
  });

  test("a whole year goes through all 12 months in order", () => {
    const seen = [];
    for (let day = new Date(2027, 0, 14); day < new Date(2028, 0, 14); ) {
      const month = getTamilMonth(day);
      if (seen.at(-1) !== month) seen.push(month);
      day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    }
    assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  test("the names are spelled the same as in the reminder form", () => {
    const names = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => name(m, 20));
    assert.deepEqual(
      names,
      inYearOrder.map((m) => m.script),
    );
  });

  test("each English month is headed by its two Tamil months", () => {
    const headings = Array.from({ length: 12 }, (_, m) => getTamilMonthNames(2027, m));
    assert.deepEqual(headings, [
      "மார்கழி – தை",
      "தை – மாசி",
      "மாசி – பங்குனி",
      "பங்குனி – சித்திரை",
      "சித்திரை – வைகாசி",
      "வைகாசி – ஆனி",
      "ஆனி – ஆடி",
      "ஆடி – ஆவணி",
      "ஆவணி – புரட்டாசி",
      "புரட்டாசி – ஐப்பசி",
      "ஐப்பசி – கார்த்திகை",
      "கார்த்திகை – மார்கழி",
    ]);
    // The same in a leap year.
    assert.equal(getTamilMonthNames(2028, 1), "தை – மாசி");
  });

  test("the 12 calendar headings of a year name all 12 Tamil months", () => {
    const headings = Array.from({ length: 12 }, (_, m) => getTamilMonthNames(2027, m));
    assert.deepEqual(
      new Set(headings.flatMap((heading) => heading.split(" – "))),
      new Set(TAMIL_MONTHS.map((m) => m.script)),
    );
  });
});
