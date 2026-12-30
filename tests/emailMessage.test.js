// The words and the look of the new email. Run with: npm test
import { Buffer } from "node:buffer";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { MONTH_TAMIL_TO_SCRIPT, TAMIL_MONTHS } from "../src/data/tamilMonths.js";
import { NAKSHATRAS, NAK_TAMIL_TO_SCRIPT } from "../src/data/nakshatras.js";
import { parseIso, yearsAt } from "../src/utils/reminderDates.js";
import { buildMessage } from "../functions/emailMessage.js";

const TODAY = "2026-12-09"; // a Wednesday
const birthday = (label, more = {}) => ({
  type: "dob",
  occasion: "birthday",
  label,
  day: 9,
  month: 12,
  year: null,
  alertMessage: `${label}'s birthday!`,
  ...more,
});
const anniversary = (label, more = {}) =>
  birthday(label, {
    occasion: "anniversary",
    alertMessage: `${label}'s anniversary!`,
    ...more,
  });
const star = (label, more = {}) => ({
  type: "tamil",
  label,
  tamilMonth: "Margazhi",
  tamilStar: "Rohini",
  alertMessage: `${label}'s star birthday!`,
  ...more,
});
const email = (...reminders) =>
  buildMessage(reminders.map((reminder) => ({ reminder, date: TODAY })), TODAY);
const on = (reminder, date, today = TODAY) => buildMessage([{ reminder, date }], today);
const subject = (...reminders) => email(...reminders).subject;

describe("the subject", () => {
  test("says what it is", () => {
    assert.equal(subject(birthday("Amma")), "Today: Amma's birthday");
    assert.equal(subject(star("Paati")), "Today: Paati's Tamil star birthday");
    assert.equal(
      subject(anniversary("Priya & Karthik")),
      "Today: Priya & Karthik's anniversary",
    );
    assert.equal(on(birthday("Appa"), "2026-12-16").subject, "In 1 week: Appa's birthday");
  });

  test("two are both named, and more are counted", () => {
    const five = ["Amma", "Appa", "Paati", "Meena", "Ravi"].map((n) => birthday(n));
    assert.equal(subject(...five), "Today: Amma's birthday and 4 more");
    assert.equal(
      subject(birthday("Amma"), anniversary("Appa")),
      "Today: Amma's birthday and Appa's anniversary",
    );
  });

  test("a name that already says it stays as it is", () => {
    for (const name of ["Amma Birthdate", "Appa's Birthday", "Ravi bday", "Amma DOB"]) {
      assert.equal(subject(birthday(name)), `Today: ${name}`);
    }
    for (const name of ["Wedding", "Our Anniversary"]) {
      assert.equal(subject(anniversary(name)), `Today: ${name}`);
    }
  });

  test("the type is in brackets when the name says something else, or isn't English", () => {
    assert.equal(subject(star("அம்மா")), "Today: அம்மா (Tamil star birthday)");
    assert.equal(subject(birthday("அம்மா")), "Today: அம்மா (Birthday)");
    assert.equal(
      subject(star("Amma Birthdate")),
      "Today: Amma Birthdate (Tamil star birthday)",
    );
    assert.equal(subject(birthday("Wedding")), "Today: Wedding (Birthday)");
    assert.equal(subject(birthday("Amma 🎂")), "Today: Amma 🎂 (Birthday)");
  });

  test("the five early choices, and the true number of days for a late one", () => {
    const days = {
      "2026-12-10": "Tomorrow",
      "2026-12-12": "In 3 days",
      "2026-12-13": "In 4 days",
      "2026-12-16": "In 1 week",
      "2026-12-23": "In 2 weeks",
      "2027-01-07": "In 29 days",
      "2027-01-08": "In 1 month",
    };
    for (const [date, words] of Object.entries(days)) {
      assert.equal(on(birthday("Amma"), date).subject, `${words}: Amma's birthday`);
    }
  });

  test("today comes first, and early ones on different days are \"Coming up\"", () => {
    const today = { reminder: birthday("Amma"), date: TODAY };
    const week = { reminder: birthday("Appa"), date: "2026-12-16" };
    const month = { reminder: star("Paati"), date: "2027-01-08" };
    const mixed = buildMessage([month, week, today], TODAY);
    assert.equal(mixed.subject, "Today: Amma's birthday");
    assert.match(mixed.preheader, /In 1 week: Appa's birthday/);
    assert.ok(mixed.text.indexOf("Today,") < mixed.text.indexOf("In 1 week,"));
    assert.ok(mixed.text.indexOf("In 1 week,") < mixed.text.indexOf("In 1 month,"));
    assert.equal(
      buildMessage([month, week], TODAY).subject,
      "Coming up: Appa's birthday and Paati's Tamil star birthday",
    );
  });
});

describe("the body", () => {
  test("has the app's name, the date, the age, the note and the links", () => {
    const { text, html } = email(
      birthday("Amma", { year: 1966, alertMessage: "Order a cake" }),
    );
    for (const words of ["Wednesday, 9 December", "Amma", "Turning 60", "Order a cake"]) {
      assert.ok(text.includes(words) && html.includes(words), words);
    }
    assert.ok(html.includes("நினைவூட்டல்கள்"));
    assert.match(html, /href="https:\/\/tamil-calendar-b4044\.web\.app\/calendar"[^>]*>Open Ninaivootal</);
    assert.match(html, /turn them off in <a href="[^"]+\/settings"/);
    assert.match(text, /turn them off in Settings: https:\S+\/settings$/);
  });

  test("years of an anniversary", () => {
    assert.match(email(anniversary("Us", { year: 2001 })).text, /\n25 years\n/);
    assert.match(email(anniversary("Us", { year: 2025 })).text, /\n1 year\n/);
  });

  test("the year of the date only when it is not this year", () => {
    assert.match(on(birthday("Amma"), "2026-12-23").text, /Wednesday, 23 December\n/);
    assert.match(on(birthday("Amma"), "2027-01-08").text, /Friday, 8 January 2027\n/);
  });

  test("the Tamil month and star, in Tamil", () => {
    assert.match(email(star("Paati")).text, /மார்கழி · ரோகிணி/);
    assert.match(email(star("Paati")).html, /<div lang="ta"[^>]*>மார்கழி · ரோகிணி</);
  });

  test("never an automatic note", () => {
    for (const one of [birthday("Amma"), anniversary("Us"), star("Paati")]) {
      assert.doesNotMatch(email(one).text, /Your note/);
    }
    assert.doesNotMatch(email(birthday("Amma", { alertMessage: "Amma" })).text, /Your note/);
    assert.doesNotMatch(email(birthday("Amma", { alertMessage: undefined })).text, /Your note/);
  });

  test("an early email says that another comes on the day", () => {
    assert.match(on(birthday("Amma"), "2026-12-16").text, /We will email you again on the day\./);
    assert.doesNotMatch(email(birthday("Amma")).text, /early/);
  });

  test("never the wish or the phone number", () => {
    const wish = { by: "sms", phone: "+447700900123", text: "Secret" };
    const message = email(birthday("Amma", { wish, wishDoneFor: "2025-12-09" }));
    assert.doesNotMatch(JSON.stringify(message), /Secret|77009|2025/);
  });
});

describe("the names copied from the app", () => {
  // Read back out of real emails, one for every month and star.
  const shown = (tamilMonth, tamilStar) =>
    email(star("Paati", { tamilMonth, tamilStar })).text.match(/^(.+) · (.+)$/m).slice(1);

  test("every Tamil month is the same as in src/data", () => {
    for (const { tamil } of TAMIL_MONTHS) {
      assert.equal(shown(tamil, "Rohini")[0], MONTH_TAMIL_TO_SCRIPT[tamil]);
    }
  });

  test("every star is the same as in src/data", () => {
    for (const { tamil } of NAKSHATRAS) {
      assert.equal(shown("Thai", tamil)[1], NAK_TAMIL_TO_SCRIPT[tamil]);
    }
  });
});

test("the age is the same as in the app", () => {
  const years = [null, undefined, 0, 90, 999, 1000, 1960.5, "1960", 1960, 1990, 2025, 2026, 2027, 2028, 2030];
  const days = [[9, 12], [29, 2], [28, 2], [31, 4], [30, 2]];
  const dates = [["2026-12-09", "2026-12-09"], ["2026-12-09", "2027-01-08"], ["2028-02-29", "2028-02-29"]];
  let withAge = 0;
  for (const type of ["dob", "tamil", undefined]) {
    for (const occasion of ["birthday", "anniversary", undefined]) {
      for (const year of years) {
        for (const [day, month] of days) {
          for (const [today, date] of dates) {
            const reminder = { type, occasion, label: "Amma", day, month, year };
            const expected = yearsAt(reminder, Number(date.slice(0, 4)), parseIso(today));
            const found = on(reminder, date, today).text.match(/^(?:Turning )?(\d+)(?: years?)?$/m);
            assert.equal(found ? Number(found[1]) : null, expected, JSON.stringify({ ...reminder, today, date }));
            if (expected) withAge++;
          }
        }
      }
    }
  }
  assert.ok(withAge > 50);
});

describe("what users type", () => {
  const EVIL = `<img src=x onerror="a()">'&\r\nBcc: x@example.com\u2028\u202e`;

  test("adds no HTML to the email, and no line to its subject", () => {
    const plain = email(birthday("Amma", { alertMessage: "x" }), star("Paati"));
    const typed = email(
      birthday(EVIL, { alertMessage: EVIL }),
      star(EVIL, { tamilMonth: EVIL, tamilStar: EVIL }),
    );
    assert.doesNotMatch(typed.subject, /[\p{Cc}\u2028\u2029\u202e]/u);
    assert.doesNotMatch(typed.html, /<img|\u202e/);
    const tags = (html) => (html.match(/<[a-z!/][^>]*>/gi) ?? []).map((t) => t.split(/[\s>]/)[0]);
    // One more note is shown: that box is the only difference.
    assert.deepEqual(new Set(tags(typed.html)), new Set(tags(plain.html)));
    assert.equal(typed.html.split("&lt;img").length - 1 > 3, true);
  });

  test("strange values still make an email", () => {
    for (const odd of [undefined, null, "", "  ", 5, true, [], {}, "constructor", "\ud83c"]) {
      const { subject: line, html } = email(
        birthday(odd, { alertMessage: odd, year: odd, occasion: odd }),
        star(odd, { tamilMonth: odd, tamilStar: odd, alertMessage: odd }),
      );
      assert.match(line, /^Today: ./);
      assert.ok(line.isWellFormed() && html.isWellFormed());
      assert.doesNotMatch(html, /undefined|function/);
    }
  });

  test("long names are cut between whole letters, and stay out of the way", () => {
    const { subject: line, text } = email(birthday("கோ".repeat(200), { alertMessage: "👨‍👩‍👧".repeat(200) }));
    assert.ok(line.length < 80);
    assert.match(line, /^Today: (கோ)+… \(Birthday\)$/);
    assert.match(text, /Your note: (👨‍👩‍👧)+…/u);
  });

  test("the longest email is under the 102 KB that Gmail shows", () => {
    for (const letter of ['"', "க", "🎂"]) {
      const many = Array.from({ length: 80 }, (_, i) =>
        birthday(`${i}${letter.repeat(300)}`, { year: 1950, alertMessage: letter.repeat(500) }),
      );
      const { html, text } = email(...many);
      assert.ok(Buffer.byteLength(html) < 102_000, `${Buffer.byteLength(html)}`);
      assert.match(text, /And 50 more\. Open Ninaivootal to see them all\./);
    }
  });
});

test("nothing to send means no email, and a wrong date is left out", () => {
  assert.equal(buildMessage([], TODAY), null);
  assert.equal(on(birthday("Amma"), "2026-12-08"), null);
  assert.equal(on(birthday("Amma"), "2026-02-30"), null);
  assert.equal(on(birthday("Amma"), undefined), null);
  assert.throws(() => buildMessage([], "today"), RangeError);
});
