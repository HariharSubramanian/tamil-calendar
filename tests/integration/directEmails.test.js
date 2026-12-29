// The new way of sending: the real function (functions/index.js) against the local
// emulators and a fake Brevo, at chosen moments. No email is ever sent.
import { after, afterEach, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import process from "node:process";
import { clearEverything, readCollection, readDocument } from "../support/emulators.js";
import { FAKE_ID, FAKE_PASS, FAKE_SECRET, startFakeBrevo } from "../support/fakeBrevo.js";

// Everything the function logs, as { severity, message, uid, status }.
let logs = [];
for (const name of ["log", "info", "warn", "error"]) {
  const original = console[name];
  console[name] = (...all) => {
    if (String(all[0]).startsWith('{"')) logs.push(JSON.parse(all[0]));
    else original(...all);
  };
}

const require = createRequire(import.meta.url);
const { dailyDigest } = require("../../functions/index.js");
const admin = require("../../functions/node_modules/firebase-admin");
const { declaredParams } = require("../../functions/node_modules/firebase-functions/lib/params");
const db = admin.firestore();
const brevo = await startFakeBrevo();

const MEENA = "MeenaMeenaMeenaMeenaMeena001";
const RAVI = "RaviRaviRaviRaviRaviRavi0002";
const DAY = "2027-01-15";
const at = (hour, day = DAY) => `${day}T${String(hour).padStart(2, "0")}:00:00+05:30`;

const setMoment = (moment) => mock.timers.setTime(new Date(moment).getTime());
async function during(moment, work) {
  mock.timers.enable({ apis: ["Date"], now: new Date(moment) });
  try {
    return await work();
  } finally {
    mock.timers.reset();
  }
}
const runAt = (moment) => during(moment, () => dailyDigest.run({}));
async function runHours(from, to, day) {
  for (let hour = from; hour <= to; hour++) await runAt(at(hour, day));
}
const direct = (setting) => (process.env.EMAIL_DIRECT_FOR = setting);

const addressOf = (uid) => `${uid.toLowerCase()}@example.com`;
async function addUser(uid = MEENA, profile = {}) {
  await admin.auth().createUser({ uid, email: addressOf(uid) });
  await db.doc(`users/${uid}`).set({ notifyByEmail: true, timezone: "Asia/Kolkata", ...profile });
}
// The IDs are r1, r2 and so on, so a name in a log can only come from the reminder.
let count = 0;
async function addReminder(label, date, more = {}, uid = MEENA) {
  const id = `r${++count}`;
  await db.doc(`users/${uid}/reminders/${id}`).set({
    type: "dob",
    occasion: "birthday",
    label,
    occurrences: [date],
    alertMessage: `Secret note for ${label}`,
    wish: { by: "sms", phone: "+447700900123", text: "Hidden wish" },
    ...more,
  });
  return id;
}
const profile = (uid = MEENA) => readDocument(`users/${uid}`);
const states = async (uid) =>
  Object.values((await profile(uid)).sentEmails ?? {}).map((e) => e.state);
// The subjects of what was sent, by the new or the old way.
const subjects = (uid = MEENA) =>
  brevo.accepted.filter((e) => e.to[0].email === addressOf(uid)).map((e) => e.subject);
const byOldWay = async (uid = MEENA) =>
  (await readCollection("mail"))
    .filter((m) => m.to.includes(addressOf(uid)))
    .map((m) => m.message.subject);
const AMMA = "Today: Amma's birthday";

// Errors that the test expects. Any other fails it.
function takeErrors() {
  // Firebase adds "Error: " and where it was logged.
  const errors = logs
    .filter((l) => l.severity === "ERROR")
    .map((l) => l.message.split("\n")[0].replace(/^Error: /, ""));
  allLogs.push(...logs);
  logs = [];
  return errors;
}
const allLogs = [];

beforeEach(async () => {
  brevo.reset();
  direct("all");
  await clearEverything();
});
afterEach(() => {
  mock.restoreAll();
  assert.deepEqual(takeErrors(), []);
  assert.deepEqual(brevo.problems, []);
  // In every test here: nothing personal in a log, or that shouldn't be in an email.
  const logged = JSON.stringify(allLogs);
  assert.doesNotMatch(logged, /@|example|Amma|Appa|Paati|Secret|Hidden|77009/);
  for (const hidden of [FAKE_ID, FAKE_SECRET, "fake%2Bsecret", FAKE_PASS]) {
    assert.ok(!logged.includes(hidden));
  }
  assert.doesNotMatch(JSON.stringify(brevo.accepted), /Hidden|77009|44770/);
});
after(async () => {
  assert.ok(allLogs.length > 100);
  await Promise.all([brevo.close(), admin.app().delete()]);
});

describe("an ordinary day", () => {
  test("one email at 6, with today's and early reminders, and the record", async () => {
    await addUser(MEENA, { email: "old@example.com", displayName: "Meena", other: 1 });
    const amma = await addReminder("Amma", DAY);
    const appa = await addReminder("Appa", "2027-01-22", { earlyDays: 7 });
    await addReminder("Off", DAY, { emailMe: false });
    await runHours(5, 5);
    assert.deepEqual(brevo.accepted, []);
    await runHours(6, 23);
    assert.equal(brevo.accepted.length, 1);
    const [email] = brevo.accepted;
    assert.deepEqual(email.sender, {
      name: "Ninaivootal",
      email: "ninaivootal.tamilcalender@gmail.com",
    });
    assert.deepEqual(email.to, [{ email: addressOf(MEENA) }]);
    assert.equal(email.subject, AMMA);
    assert.match(email.textContent, /In 1 week, Friday, 22 January\n\nAppa's birthday/);
    assert.match(email.htmlContent, /Secret note for Amma/);
    assert.deepEqual(await readCollection("mail"), []);

    const { sentEmails, ...rest } = await profile();
    const sentAt = new Date(at(6)).getTime();
    assert.deepEqual(sentEmails, {
      [`${DAY}_${amma}_day`]: { state: "sent", at: sentAt },
      [`2027-01-22_${appa}_early7`]: { state: "sent", at: sentAt },
    });
    assert.deepEqual(rest, {
      notifyByEmail: true,
      timezone: "Asia/Kolkata",
      other: 1,
      checkedTo: DAY,
      lastNotified: { date: DAY, sentIds: [amma] },
    });
    await runAt(at(6, "2027-01-22"));
    assert.deepEqual(subjects(), [AMMA, "Today: Appa's birthday"]);
  });

  test("a reminder added later the same day is emailed alone", async () => {
    await addUser();
    const amma = await addReminder("Amma", DAY);
    await runAt(at(6));
    const appa = await addReminder("Appa", DAY);
    await runHours(14, 16);
    assert.deepEqual(subjects(), [AMMA, "Today: Appa's birthday"]);
    assert.deepEqual((await profile()).lastNotified.sentIds.sort(), [amma, appa].sort());
  });

  test("nobody gets one with email off, without an address, or with nothing due", async () => {
    await addUser(MEENA, { notifyByEmail: false });
    await addReminder("Amma", DAY);
    await db.doc(`users/${RAVI}`).set({ notifyByEmail: true });
    await addReminder("Amma", DAY, {}, RAVI);
    await addUser("Nothing");
    await runHours(6, 8);
    assert.deepEqual(brevo.accepted, []);
    assert.equal((await profile("Nothing")).checkedTo, DAY);
  });

  test("the email goes to the sign-in address, in the user's own time zone", async () => {
    await addUser(MEENA, { email: "other@example.com", timezone: "America/New_York" });
    await addUser(RAVI, { timezone: "Mars/Olympus" }); // counts as Indian time
    for (const uid of [MEENA, RAVI]) {
      await addReminder("Amma", "2027-01-14", {}, uid);
      await addReminder("Appa", DAY, {}, uid);
    }
    await runAt("2027-01-15T02:00:00Z"); // 21:00 on the 14th in New York
    assert.deepEqual(subjects(), [AMMA]);
    assert.deepEqual(subjects(RAVI), ["Today: Appa's birthday"]);
  });

  test("flying west doesn't send an earlier day's email again", async () => {
    await addUser();
    await addReminder("Amma", "2027-01-14");
    await addReminder("Appa", DAY);
    await runAt(at(6, "2027-01-14"));
    await runAt(at(6));
    await db.doc(`users/${MEENA}`).update({ timezone: "America/New_York" });
    await runAt("2027-01-14T21:00:00-05:00");
    assert.deepEqual(subjects(), [AMMA, "Today: Appa's birthday"]);
  });

  test("old entries are cleared, and a year later the email comes again", async () => {
    await addUser();
    await addReminder("Amma", DAY, { occurrences: [DAY, "2028-01-15"] });
    await runAt(at(6));
    await runAt(at(6, "2027-03-05"));
    assert.deepEqual((await profile()).sentEmails, {});
    await runAt(at(6, "2028-01-15"));
    assert.deepEqual(subjects(), [AMMA, AMMA]);
  });

  test("one user's bad data doesn't stop the others, or leave a claim behind", async () => {
    await addUser(MEENA);
    await addReminder("Amma", DAY, { label: { toString: "no" } }); // breaks the email
    await addUser(RAVI, { sentEmails: { odd: null } });
    await addReminder("Amma", DAY, {}, RAVI);
    await runAt(at(6));
    assert.deepEqual(takeErrors(), ["Email failed for one user"]);
    assert.equal((await profile()).sentEmails, undefined);
    assert.deepEqual(subjects(RAVI), [AMMA]);
  });
});

// ---------------------------------------------------------------------------
// Stopping at every step. The run is cut off there, as if the computer had been
// switched off: nothing after that moment reaches Firestore, Auth or Brevo.
// ---------------------------------------------------------------------------
const { Query, DocumentReference } = admin.firestore;

// Runs once and stops at step `n`, "before" it is done or "after". Says whether the
// run had that many steps.
async function runAndStop(moment, n, when) {
  let step = 0;
  let stopped = false;
  const patches = [];
  const patch = (object, name) => {
    const original = object[name];
    patches.push(() => (object[name] = original));
    object[name] = async function (...all) {
      if (stopped) throw new Error("stopped");
      const isLast = ++step === n;
      if (isLast && when === "before") {
        stopped = true;
        throw new Error("stopped");
      }
      const result = await original.apply(this, all);
      if (isLast) {
        stopped = true;
        throw new Error("stopped");
      }
      return result;
    };
  };
  patch(Query.prototype, "get");
  patch(DocumentReference.prototype, "update");
  patch(Object.getPrototypeOf(db), "runTransaction");
  patch(Object.getPrototypeOf(Object.getPrototypeOf(admin.auth())), "getUsers");
  patch(globalThis, "fetch");
  try {
    await runAt(moment);
  } catch {
    // Stopped at the very start.
  } finally {
    patches.forEach((undo) => undo());
  }
  return stopped;
}

describe("a run that stops half way", () => {
  // Each reminder must be in exactly one email, whatever the step.
  async function expectOnce(amma, note) {
    const all = brevo.accepted.map((e) => e.textContent).join("\n");
    assert.equal(all.split("Amma's birthday").length - 1, 1, note);
    assert.equal(all.split("Appa's birthday").length - 1, 1, note);
    const saved = await profile();
    assert.deepEqual(await states(), ["sent", "sent"], note);
    assert.deepEqual(saved.lastNotified, { date: DAY, sentIds: [amma] }, note);
    assert.equal(saved.checkedTo, DAY, note);
  }
  async function prepare() {
    brevo.reset();
    await clearEverything();
    await addUser();
    await addReminder("Appa", "2027-01-22", { earlyDays: 7 });
    return addReminder("Amma", DAY);
  }

  test("at any step, before or after it: every email still comes once", async () => {
    let steps = 0;
    for (const when of ["before", "after"]) {
      for (let n = 1; ; n++) {
        const amma = await prepare();
        if (!(await runAndStop(at(6), n, when))) break;
        steps++;
        await runHours(7, 9);
        await expectOnce(amma, `${when} step ${n}`);
      }
    }
    assert.ok(steps >= 16, `${steps} steps`);
    takeErrors();
  });

  test("at any step of the next run, which asks Brevo about the lost answer", async () => {
    let steps = 0;
    for (const happened of ["lost", 500]) {
      for (const when of ["before", "after"]) {
        for (let n = 1; ; n++) {
          const amma = await prepare();
          brevo.instead = (name) => (name === "POST /smtp/email" ? happened : undefined);
          await runAt(at(6));
          brevo.instead = () => undefined;
          if (!(await runAndStop(at(7), n, when))) break;
          steps++;
          await runHours(8, 10);
          await expectOnce(amma, `${happened}, ${when} step ${n}`);
        }
      }
    }
    assert.ok(steps >= 20, `${steps} steps`);
    takeErrors();
  });
});

describe("when Brevo has a problem", () => {
  const forEmails = (answer) => (name) => (name === "POST /smtp/email" ? answer : undefined);
  const UNKNOWN = "Result unknown, a later run will ask Brevo";
  const REFUSED = "Brevo refused the email";

  test("no answer for 15 seconds: the next run finds out, and sends it", async () => {
    await addUser();
    await addReminder("Amma", DAY);
    brevo.instead = forEmails("silent");
    const started = performance.now();
    await runAt(at(6));
    const seconds = (performance.now() - started) / 1000;
    assert.ok(seconds > 14 && seconds < 20, `${seconds} seconds`);
    assert.deepEqual(await states(), ["sending"]);
    assert.deepEqual(takeErrors(), [UNKNOWN]);
    brevo.instead = () => undefined;
    await runAt("2027-01-15T06:20:00+05:30"); // too soon to ask
    assert.deepEqual(subjects(), []);
    await runAt(at(7));
    assert.deepEqual(subjects(), [AMMA]);
  });

  test("500: the same, and the email isn't sent twice if Brevo had it", async () => {
    await addUser();
    await addReminder("Amma", DAY);
    for (const [hour, answer] of [[6, 500], [7, "lost"]]) {
      brevo.instead = forEmails(answer);
      await runAt(at(hour));
    }
    assert.deepEqual(takeErrors(), [UNKNOWN, UNKNOWN]);
    brevo.instead = () => undefined;
    await runHours(8, 12);
    assert.deepEqual(subjects(), [AMMA]);
    assert.deepEqual(await states(), ["sent"]);
  });

  test("400: only that user's email fails, and it is tried again", async () => {
    await addUser(MEENA);
    await addReminder("Amma", DAY);
    await addUser(RAVI);
    await addReminder("Appa", DAY, {}, RAVI);
    let first = true;
    brevo.instead = (name) => {
      if (name !== "POST /smtp/email" || !first) return undefined;
      first = false;
      return 400;
    };
    await runAt(at(6));
    assert.deepEqual(takeErrors(), [REFUSED]);
    assert.equal(brevo.accepted.length, 1);
    await runHours(7, 8);
    assert.deepEqual([subjects(MEENA), subjects(RAVI)], [[AMMA], ["Today: Appa's birthday"]]);
  });

  for (const status of [401, 429]) {
    test(`${status}: the run stops, nothing is lost, and the next one sends`, async () => {
      for (const uid of [MEENA, RAVI]) {
        await addUser(uid);
        await addReminder("Amma", DAY, {}, uid);
      }
      brevo.instead = () => status;
      await runAt(at(6));
      assert.deepEqual(takeErrors(), [
        "Brevo refused to show its blocked list",
        REFUSED,
        "Stopped early, the rest wait for the next hour",
      ]);
      assert.equal(brevo.asked.filter((name) => name === "POST /smtp/email").length, 1);
      assert.deepEqual([await states(MEENA), await states(RAVI)], [[], []]);
      brevo.instead = () => undefined;
      await runAt(at(7));
      assert.deepEqual([subjects(MEENA), subjects(RAVI)], [[AMMA], [AMMA]]);
    });
  }

  test("three without an answer in a row: the run stops", async () => {
    const uids = Array.from({ length: 5 }, (_, i) => `User${i}`);
    for (const uid of uids) {
      await addUser(uid);
      await addReminder("Amma", DAY, {}, uid);
    }
    brevo.instead = forEmails(500);
    await runAt(at(6));
    assert.equal(brevo.asked.filter((name) => name === "POST /smtp/email").length, 3);
    assert.equal(takeErrors().length, 4);
    brevo.instead = () => undefined;
    await runAt(at(7));
    for (const uid of uids) assert.deepEqual(subjects(uid), [AMMA]);
  });

  test("today's email is lost only when Brevo is down all day, and that is an error", async () => {
    const next = "2027-01-16";
    await addUser();
    await addReminder("Amma", DAY);
    brevo.instead = () => 500;
    await runHours(6, 22);
    brevo.instead = () => undefined;
    await runAt(at(23));
    assert.deepEqual(subjects(), [AMMA], "back in the last hour");
    takeErrors();

    await addReminder("Appa", next);
    brevo.instead = () => 500;
    await runHours(6, 23, next);
    takeErrors();
    brevo.instead = () => undefined;
    await runHours(6, 7, "2027-01-17");
    assert.deepEqual(subjects(), [AMMA]);
    assert.deepEqual(takeErrors(), ["An email was missed: its day is over"]);
  });

  for (const status of [401, 500]) {
    test(`an early email is sent up to 3 days late after ${status} all day`, async () => {
      await addUser();
      await addReminder("Appa", "2027-01-22", { earlyDays: 7 });
      brevo.instead = () => status;
      for (const day of [DAY, "2027-01-16", "2027-01-17"]) await runHours(6, 23, day);
      takeErrors();
      brevo.instead = () => undefined;
      await runHours(6, 9, "2027-01-18");
      assert.deepEqual(subjects(), ["In 4 days: Appa's birthday"]);
      takeErrors();
    });
  }

  test("an early email for a reminder added on a bad afternoon comes the next day", async () => {
    await addUser();
    await runAt(at(6)); // nothing due, so today is finished
    await addReminder("Appa", "2027-01-22", { earlyDays: 7 });
    brevo.instead = () => 401;
    await runHours(14, 23);
    takeErrors();
    brevo.instead = () => undefined;
    await runAt(at(6, "2027-01-16"));
    assert.deepEqual(subjects(), ["In 6 days: Appa's birthday"]);
  });
});

describe("the pass for each run", () => {
  const NO_PASS = "Brevo gave no pass";
  const PASS = "POST /realms/partner/oauth/token";
  const OLD = "Today: Amma";

  test("a new one in each run, first of all, and only for our own emails", async () => {
    await addUser();
    await addReminder("Amma", DAY);
    await runHours(6, 8);
    assert.equal(brevo.passes.size, 3);
    assert.equal(brevo.asked[0], PASS);
    assert.equal(brevo.asked.filter((name) => name === PASS).length, 3);
    for (const scope of brevo.scopes) {
      assert.deepEqual(scope.split(" ").sort(), [
        "transactional.email:read",
        "transactional.email:write",
      ]);
    }
    assert.deepEqual(subjects(), [AMMA]);
  });

  const withPass = (access_token) => JSON.stringify({ access_token });
  for (const [what, answer, status] of [
    ["400", 400, 400],
    ["401", 401, 401],
    ["429", 429, 429],
    ["500", 500, 500],
    ["no answer for 15 seconds", "silent", "no answer"],
    ["a lost connection", "lost", "no answer"],
    ["a redirect", "redirect", "no answer"],
    ["an answer that is not JSON", "<html>Hello</html>", 200],
    ["an empty answer", "", 200],
    ["an answer without a pass", "{}", 200],
    ["a pass that is not text", withPass(5), 200],
    ["a pass that can't be sent", withPass(`${FAKE_PASS}\nmore`), 200],
  ]) {
    test(`${what}: no email, no claim, one error, and the next hour sends once`, async () => {
      direct(MEENA); // and Ravi is on the old way
      for (const uid of [MEENA, RAVI]) {
        await addUser(uid);
        await addReminder("Amma", DAY, {}, uid);
      }
      await addReminder("Appa", "2027-01-22", { earlyDays: 7 });
      brevo.insteadOfPass = answer;
      await runAt(at(6));
      const errors = logs.filter((l) => l.severity === "ERROR");
      assert.deepEqual(errors.map((l) => l.status), [status]);
      assert.deepEqual(takeErrors(), [NO_PASS]);
      assert.deepEqual(brevo.asked, [PASS]);
      assert.equal((await profile()).sentEmails, undefined);
      assert.deepEqual(await byOldWay(RAVI), [OLD]);

      brevo.insteadOfPass = undefined;
      await runHours(7, 9);
      assert.deepEqual(subjects(), [AMMA]);
      assert.match(brevo.accepted[0].textContent, /Appa's birthday/);
      assert.deepEqual(await states(), ["sent", "sent"]);
      assert.deepEqual(await byOldWay(RAVI), [OLD]);
      assert.deepEqual(await byOldWay(MEENA), []);
    });
  }

  test("one that stops working in the middle: nothing is lost or sent twice", async () => {
    const uids = [MEENA, RAVI, "Third"];
    for (const uid of uids) {
      await addUser(uid);
      await addReminder("Amma", DAY, {}, uid);
    }
    await addUser("Old");
    await addReminder("Amma", DAY, {}, "Old");
    brevo.instead = () => (brevo.accepted.length > 0 ? 401 : undefined);
    await runAt(at(6));
    assert.equal(brevo.accepted.length, 1);
    assert.deepEqual(takeErrors(), [
      "Brevo refused the email",
      "Stopped early, the rest wait for the next hour",
    ]);
    const all = [...uids, "Old"];
    const claims = (await Promise.all(all.map((uid) => states(uid)))).flat();
    assert.deepEqual(claims, ["sent"]);
    brevo.instead = () => undefined;
    await runHours(7, 8);
    for (const uid of all) assert.deepEqual(subjects(uid), [AMMA]);
  });

  test("one that stops working for a single user leaves the old way alone", async () => {
    direct(MEENA);
    for (const uid of [MEENA, RAVI]) {
      await addUser(uid);
      await addReminder("Amma", DAY, {}, uid);
    }
    brevo.instead = (name) => (name === "POST /smtp/email" ? 401 : undefined);
    await runAt(at(6));
    assert.deepEqual(takeErrors(), ["Brevo refused the email"]);
    assert.deepEqual([await states(), await byOldWay(RAVI)], [[], [OLD]]);
    brevo.instead = () => undefined;
    await runHours(7, 8);
    assert.deepEqual([subjects(), await byOldWay(RAVI)], [[AMMA], [OLD]]);
  });

  test("none after a lost answer: Brevo is asked later, and nothing comes twice", async () => {
    await addUser();
    await addReminder("Amma", DAY);
    brevo.instead = (name) => (name === "POST /smtp/email" ? "lost" : undefined);
    await runAt(at(6));
    brevo.instead = () => undefined;
    brevo.insteadOfPass = 401;
    await runHours(7, 11); // longer than the 3 hours after which it is sent again
    assert.deepEqual(await states(), ["sending"]);
    assert.equal(takeErrors().length, 6);
    brevo.insteadOfPass = undefined;
    await runHours(12, 13);
    assert.deepEqual([subjects(), await states()], [[AMMA], ["sent"]]);
  });

  test("none all day: an early email comes up to 3 days late", async () => {
    await addUser();
    await addReminder("Appa", "2027-01-22", { earlyDays: 7 });
    brevo.insteadOfPass = 401;
    for (const day of [DAY, "2027-01-16", "2027-01-17"]) await runHours(0, 23, day);
    takeErrors();
    brevo.insteadOfPass = undefined;
    await runHours(6, 9, "2027-01-18");
    assert.deepEqual(subjects(), ["In 4 days: Appa's birthday"]);
  });

  test("none since a reminder was added: its early email comes the next day", async () => {
    await addUser();
    await runAt(at(6)); // nothing due, so today is finished
    assert.equal((await profile()).checkedTo, DAY);
    await addReminder("Appa", "2027-01-22", { earlyDays: 7 });
    brevo.insteadOfPass = 500;
    await runHours(14, 23);
    takeErrors();
    brevo.insteadOfPass = undefined;
    await runHours(6, 8, "2027-01-16");
    assert.deepEqual(subjects(), ["In 6 days: Appa's birthday"]);
  });

  test("nobody on the new way: the secrets are not even read", async () => {
    direct("");
    await addUser();
    await addReminder("Amma", DAY);
    const read = [];
    for (const secret of declaredParams.filter(({ name }) => name.startsWith("BREVO_"))) {
      const original = secret.value;
      mock.method(secret, "value", function () {
        read.push(secret.name);
        return original.call(secret);
      });
    }
    await runAt(at(6));
    assert.deepEqual([read, brevo.asked, await byOldWay()], [[], [], [OLD]]);
    direct("all");
    await runAt(at(7));
    assert.deepEqual(read, ["BREVO_CLIENT_ID", "BREVO_CLIENT_SECRET"]);
  });
});

describe("one run at a time, and in time", () => {
  test("two runs at the same moment send one email", async () => {
    await addUser();
    await addReminder("Amma", DAY);
    for (const hour of [6, 7]) {
      await during(at(hour), () => Promise.all([dailyDigest.run({}), dailyDigest.run({})]));
    }
    assert.deepEqual(subjects(), [AMMA]);
  });

  test("two runs at the same moment after a lost answer send no second one", async () => {
    await addUser();
    await addReminder("Amma", DAY);
    brevo.instead = (name) => (name === "POST /smtp/email" ? "lost" : undefined);
    await runAt(at(6));
    brevo.instead = () => undefined;
    await during(at(7), () => Promise.all([dailyDigest.run({}), dailyDigest.run({})]));
    assert.deepEqual(subjects(), [AMMA]);
    assert.equal(takeErrors().length, 1);
  });

  test("no new emails after 480 seconds, and today's went before the early ones", async () => {
    await addUser(MEENA);
    await addReminder("Appa", "2027-01-22", { earlyDays: 7 });
    await addUser(RAVI);
    await addReminder("Amma", DAY, {}, RAVI);
    brevo.onEmail = async () => setMoment("2027-01-15T06:08:01+05:30");
    await runAt(at(6));
    assert.deepEqual([subjects(MEENA), subjects(RAVI)], [[], [AMMA]]);
    assert.deepEqual(takeErrors(), ["Stopped early, the rest wait for the next hour"]);
    await runAt(at(7));
    assert.deepEqual(subjects(MEENA), ["In 1 week: Appa's birthday"]);
  });

  test("the function has 540 seconds, no retries and only these secrets", () => {
    const { timeoutSeconds, scheduleTrigger, secretEnvironmentVariables } = dailyDigest.__endpoint;
    assert.equal(timeoutSeconds, 540);
    assert.equal(scheduleTrigger.retryConfig.retryCount, 0);
    assert.deepEqual(secretEnvironmentVariables, [
      { key: "BREVO_CLIENT_ID" },
      { key: "BREVO_CLIENT_SECRET" },
    ]);
  });
});

describe("accounts", () => {
  test("an account deleted while sending is not brought back", async () => {
    await addUser();
    const amma = await addReminder("Amma", DAY);
    brevo.onEmail = async () => {
      await db.doc(`users/${MEENA}/reminders/${amma}`).delete();
      await db.doc(`users/${MEENA}`).delete();
      await admin.auth().deleteUser(MEENA);
    };
    await runAt(at(6));
    brevo.onEmail = async () => {};
    await runAt(at(7));
    assert.equal(brevo.accepted.length, 1);
    assert.equal(await profile(), null);
  });

  test("Unsubscribe switches email off, and switching it on again works", async () => {
    await addUser();
    await addReminder("Amma", DAY);
    brevo.blocked.set(addressOf(MEENA), "unsubscribedViaEmail");
    await runAt(at(6));
    assert.deepEqual(brevo.accepted, []);
    assert.equal((await profile()).notifyByEmail, false);

    await db.doc(`users/${MEENA}`).update({ notifyByEmail: true });
    await runAt(at(7));
    assert.deepEqual(subjects(), [AMMA]);
    assert.equal(brevo.blocked.size, 0);
    const saved = await profile();
    assert.equal(saved.notifyByEmail, true);
    assert.equal(saved.emailStopped, undefined);
  });

  test("switched on again while the blocked list can't be read: it stays on", async () => {
    await addUser(MEENA, { emailStopped: "unsubscribed" });
    await addReminder("Amma", DAY);
    brevo.blocked.set(addressOf(MEENA), "unsubscribedViaEmail");
    brevo.instead = (name) => (name === "GET /smtp/blockedContacts" ? 500 : undefined);
    await runAt(at(6));
    brevo.instead = () => undefined;
    await runAt(at(7));
    assert.equal((await profile()).notifyByEmail, true);
    assert.deepEqual(subjects(), [AMMA]);
    assert.deepEqual(takeErrors(), ["Brevo refused to show its blocked list"]);
  });

  test("other blocks only log an error, also far down a long list", async () => {
    await addUser();
    await addReminder("Amma", DAY);
    for (let i = 0; i < 230; i++) brevo.blocked.set(`other${i}@example.com`, "hardBounce");
    brevo.blocked.set(addressOf(MEENA).toUpperCase(), "contactFlaggedAsSpam");
    await runAt(at(6));
    assert.deepEqual(brevo.accepted, []);
    assert.equal((await profile()).notifyByEmail, true);
    assert.deepEqual(takeErrors(), ["Brevo blocks this user"]);
  });
});

describe("who is on the new way", () => {
  async function addBoth() {
    for (const uid of [MEENA, RAVI]) {
      await addUser(uid, { email: addressOf(uid), displayName: "Name" });
      await addReminder("Amma", DAY, {}, uid);
    }
  }
  const everything = async () => ({
    new: [subjects(MEENA), subjects(RAVI)],
    old: [await byOldWay(MEENA), await byOldWay(RAVI)],
  });
  const OLD = "Today: Amma";

  test("empty: nobody, and Brevo is never asked", async () => {
    for (const setting of ["", undefined]) {
      await clearEverything();
      if (setting === undefined) delete process.env.EMAIL_DIRECT_FOR;
      else direct(setting);
      await addBoth();
      await runHours(6, 8);
      assert.deepEqual(await everything(), { new: [[], []], old: [[OLD], [OLD]] });
      assert.deepEqual(brevo.asked, []);
      const { lastNotified, ...rest } = await profile();
      assert.equal(lastNotified.date, DAY);
      assert.deepEqual(Object.keys(rest).sort(), ["displayName", "email", "notifyByEmail", "timezone"]);
    }
  });

  test("one user: only that one", async () => {
    direct(RAVI);
    await addBoth();
    await runHours(6, 8);
    assert.deepEqual(await everything(), { new: [[], [AMMA]], old: [[OLD], []] });
  });

  test("all: everyone", async () => {
    await addBoth();
    await runHours(6, 8);
    assert.deepEqual(await everything(), { new: [[AMMA], [AMMA]], old: [[], []] });
  });

  test("anything else, or an ID nobody has: nobody, with an error", async () => {
    await addBoth();
    direct("everyone");
    await runAt(at(6));
    assert.deepEqual(takeErrors(), ["EMAIL_DIRECT_FOR must be empty, one user ID or all"]);
    direct(RAVI.replace("2", "3"));
    await runAt(at(7));
    assert.deepEqual(takeErrors(), ["EMAIL_DIRECT_FOR is not the ID of a user"]);
    assert.deepEqual(await everything(), { new: [[], []], old: [[OLD], [OLD]] });
    assert.deepEqual(brevo.asked, []);
  });

  test("changing over and going back in the middle of a day sends nothing twice", async () => {
    await addUser();
    await addReminder("One", DAY);
    direct("");
    await runAt(at(6));
    direct(MEENA);
    await runAt(at(7));
    await addReminder("Two", DAY);
    await runAt(at(8));
    direct("");
    await runAt(at(9));
    await addReminder("Three", DAY);
    await runAt(at(10));
    direct("all");
    await runAt(at(11));
    await addReminder("Four", DAY);
    await runAt(at(12));
    direct("");
    await runAt(at(13));
    assert.deepEqual((await byOldWay()).sort(), ["Today: One", "Today: Three"]);
    assert.deepEqual(subjects(), ["Today: Two's birthday", "Today: Four's birthday"]);
  });

  test("going back after a lost answer that Brevo has settled sends nothing twice", async () => {
    await addUser();
    await addReminder("Amma", DAY);
    brevo.instead = (name) => (name === "POST /smtp/email" ? "lost" : undefined);
    await runAt(at(6));
    await runAt(at(7));
    direct("");
    await runAt(at(8));
    assert.deepEqual([subjects(), await byOldWay()], [[AMMA], []]);
    assert.equal(takeErrors().length, 1);
  });

  test("the record from before v1.4.1 still stops a second email", async () => {
    await addUser(MEENA, { lastNotifiedDate: DAY });
    await addReminder("Amma", DAY);
    await addReminder("Appa", "2027-01-16");
    await runAt(at(10));
    assert.deepEqual(subjects(), []);
    await runAt(at(6, "2027-01-16"));
    assert.deepEqual(subjects(), ["Today: Appa's birthday"]);
    assert.equal((await profile()).lastNotifiedDate, undefined);
  });

  test("an emulator without a fake Brevo sends nothing, and leaves no claim", async () => {
    await addUser();
    await addReminder("Amma", DAY);
    const address = process.env.FAKE_BREVO;
    process.env.FAKE_BREVO = "https://api.brevo.com";
    try {
      await assert.rejects(runAt(at(6)), /must not use the real Brevo/);
    } finally {
      process.env.FAKE_BREVO = address;
    }
    assert.equal((await profile()).sentEmails, undefined);
  });
});
