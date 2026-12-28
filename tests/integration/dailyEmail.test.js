// The real daily email function (functions/index.js), run against the local
// emulators at chosen moments. Nothing is sent: the tests read the message the
// function puts in the `mail` collection.
import { after, afterEach, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { buildOccurrences } from "../../src/utils/buildOccurrences.js";
import { closeApp, reminders, signInAsNewUser } from "../support/app.js";
import {
  clearEverything,
  readCollection,
  readDocument,
} from "../support/emulators.js";

const loggedErrors = [];
console.info = console.warn = () => {}; // the function logs every run
// The function logs JSON. Node's own warnings can also come this way.
console.error = (line) => {
  if (String(line).startsWith("{")) loggedErrors.push(line);
};

const require = createRequire(import.meta.url);
const { dailyDigest } = require("../../functions/index.js");
const admin = require("../../functions/node_modules/firebase-admin");
const db = admin.firestore();

const JAN_15_6AM = "2027-01-15T06:00:00+05:30";

// Runs the function as if it were this moment.
async function runAt(moment) {
  mock.timers.enable({ apis: ["Date"], now: new Date(moment) });
  try {
    await dailyDigest.run({});
  } finally {
    mock.timers.reset();
  }
}

async function addUser(uid, profile = {}, address = `${uid}@example.com`) {
  await admin.auth().createUser({ uid, email: address });
  await db.doc(`users/${uid}`).set({
    notifyByEmail: true,
    timezone: "Asia/Kolkata",
    ...profile,
  });
}

const addReminder = (uid, label, date, fields = {}) =>
  db.doc(`users/${uid}/reminders/${label}`).set({
    type: "dob",
    occasion: "birthday",
    label,
    occurrences: [date],
    ...fields,
  });

const emailsTo = async (address) =>
  (await readCollection("mail")).filter((m) => m.to.includes(address));
const listed = (email) => [...email.message.text.matchAll(/• (\S+)/g)].map((m) => m[1]);
const emailedTo = async (uid) =>
  (await emailsTo(`${uid}@example.com`)).map((e) => listed(e).sort());

beforeEach(async () => {
  loggedErrors.length = 0;
  await clearEverything();
});
afterEach(() => assert.deepEqual(loggedErrors, []));
after(async () => {
  await Promise.all([closeApp(), admin.app().delete()]);
});

describe("which day", () => {
  test("only today's reminders are in the email", async () => {
    await addUser("meena");
    await addReminder("meena", "Yesterday", "2027-01-14");
    await addReminder("meena", "Today", "2027-01-15");
    await addReminder("meena", "Tomorrow", "2027-01-16");
    await runAt(JAN_15_6AM);
    assert.deepEqual(await emailedTo("meena"), [["Today"]]);
  });

  test("no reminder today means no email", async () => {
    await addUser("meena");
    await addReminder("meena", "Tomorrow", "2027-01-16");
    await runAt(JAN_15_6AM);
    assert.deepEqual(await readCollection("mail"), []);
  });

  test("a reminder saved by the app is emailed on its dates, year after year", async () => {
    const { uid, email } = await signInAsNewUser();
    const paati = { type: "tamil", label: "Paati", tamilMonth: "Margazhi" };
    Object.assign(paati, { tamilStar: "Visakam", emailMe: true });
    const from = new Date(2027, 0, 1);
    await reminders.addReminder(reminders.newReminderRef(uid), {
      ...paati,
      occurrences: buildOccurrences(paati, 5, from),
    });
    await db.doc(`users/${uid}`).set({ notifyByEmail: true, timezone: "Asia/Kolkata" });
    for (const day of ["2027-01-02", "2027-01-03", "2027-01-04", "2027-12-24"]) {
      await runAt(`${day}T06:00:00+05:30`);
    }
    const emails = await emailsTo(email);
    assert.equal(emails.length, 2);
    const text = emails.map((e) => e.message.text).join();
    assert.match(text, /3 January,? 2027/);
    assert.match(text, /24 December,? 2027/);
  });
});

describe("what time", () => {
  test("nothing is sent before 6 AM, and the email goes at 6 AM", async () => {
    await addUser("meena");
    await addReminder("meena", "Amma", "2027-01-15");
    await runAt("2027-01-15T00:00:00+05:30");
    await runAt("2027-01-15T05:59:00+05:30");
    assert.deepEqual(await emailedTo("meena"), []);
    await runAt(JAN_15_6AM);
    assert.deepEqual(await emailedTo("meena"), [["Amma"]]);
  });

  test("each user's own time zone decides the day and the hour", async () => {
    // At this moment it is 7:30 on the 15th in Chennai, 02:00 on the 15th in
    // London and 21:00 on the 14th in New York.
    const zones = {
      chennai: "Asia/Calcutta", // the name Chrome gives for Asia/Kolkata
      london: "Europe/London",
      newyork: "America/New_York",
    };
    for (const [uid, timezone] of Object.entries(zones)) {
      await addUser(uid, { timezone });
      await addReminder(uid, "The14th", "2027-01-14");
      await addReminder(uid, "The15th", "2027-01-15");
    }
    await runAt("2027-01-15T02:00:00Z");
    assert.deepEqual(await emailedTo("chennai"), [["The15th"]]);
    assert.deepEqual(await emailedTo("london"), []);
    assert.deepEqual(await emailedTo("newyork"), [["The14th"]]);
  });

  test("a missing or unknown time zone counts as Indian time", async () => {
    await addUser("missing");
    await db.doc("users/missing").update({
      timezone: admin.firestore.FieldValue.delete(),
    });
    await addUser("unknown", { timezone: "Mars/Olympus" });
    for (const uid of ["missing", "unknown"]) {
      await addReminder(uid, "Amma", "2027-01-15");
    }
    await runAt("2027-01-15T05:30:00+05:30");
    assert.deepEqual(await readCollection("mail"), []);
    await runAt(JAN_15_6AM);
    assert.deepEqual(await emailedTo("missing"), [["Amma"]]);
    assert.deepEqual(await emailedTo("unknown"), [["Amma"]]);
  });
});

describe("no duplicates", () => {
  test("running every hour sends one email that day, and the next day's works", async () => {
    await addUser("meena");
    await addReminder("meena", "Amma", "2027-01-15");
    await addReminder("meena", "Appa", "2027-01-16");
    for (let hour = 0; hour < 24; hour++) {
      await runAt(`2027-01-15T${String(hour).padStart(2, "0")}:00:00+05:30`);
    }
    assert.deepEqual(await emailedTo("meena"), [["Amma"]]);
    await runAt("2027-01-16T06:00:00+05:30");
    assert.deepEqual((await emailedTo("meena")).sort(), [["Amma"], ["Appa"]]);
  });

  test("a reminder added later the same day is emailed alone", async () => {
    await addUser("meena");
    await addReminder("meena", "Amma", "2027-01-15");
    await runAt(JAN_15_6AM);
    await addReminder("meena", "Late", "2027-01-15");
    await runAt("2027-01-15T14:00:00+05:30");
    await runAt("2027-01-15T15:00:00+05:30");
    assert.deepEqual((await emailedTo("meena")).sort(), [["Amma"], ["Late"]]);
    const { lastNotified } = await readDocument("users/meena");
    assert.equal(lastNotified.date, "2027-01-15");
    assert.deepEqual(lastNotified.sentIds.sort(), ["Amma", "Late"]);
  });

  test("the record kept before v1.4.1 still stops a second email", async () => {
    await addUser("meena", { lastNotifiedDate: "2027-01-15" });
    await addReminder("meena", "Amma", "2027-01-15");
    await addReminder("meena", "Appa", "2027-01-16");
    await runAt("2027-01-15T10:00:00+05:30");
    assert.deepEqual(await emailedTo("meena"), []);
    await runAt("2027-01-16T06:00:00+05:30");
    assert.deepEqual(await emailedTo("meena"), [["Appa"]]);
    assert.equal((await readDocument("users/meena")).lastNotifiedDate, undefined);
  });
});

// KNOWN BUG, reported in v1.5.1 and planned for v1.6.1. Only the latest day's emails
// are remembered, so a day that comes round again after flying west is resent.
test(
  "flying west doesn't send an earlier day's email again",
  { todo: "known bug: the 14th is emailed twice" },
  async () => {
    await addUser("meena");
    await addReminder("meena", "The14th", "2027-01-14");
    await addReminder("meena", "The15th", "2027-01-15");
    await runAt("2027-01-14T06:00:00+05:30");
    await runAt(JAN_15_6AM);
    await db.doc("users/meena").update({ timezone: "America/New_York" });
    await runAt("2027-01-14T21:00:00-05:00");
    assert.deepEqual((await emailedTo("meena")).sort(), [["The14th"], ["The15th"]]);
  },
);

describe("email off", () => {
  test("only reminders with email off are left out, and aren't recorded", async () => {
    await addUser("meena");
    await addReminder("meena", "Old", "2027-01-15");
    await addReminder("meena", "On", "2027-01-15", { emailMe: true });
    await addReminder("meena", "Off", "2027-01-15", { emailMe: false });
    await runAt(JAN_15_6AM);
    assert.deepEqual(await emailedTo("meena"), [["Old", "On"]]);
    const { lastNotified } = await readDocument("users/meena");
    assert.deepEqual(lastNotified.sentIds.sort(), ["Old", "On"]);

    await db.doc("users/meena/reminders/Off").update({ emailMe: true });
    await runAt("2027-01-15T09:00:00+05:30");
    assert.deepEqual((await emailedTo("meena")).sort(), [["Off"], ["Old", "On"]]);
  });

  test("no email when all of today's reminders are off", async () => {
    await addUser("meena");
    await addReminder("meena", "Amma", "2027-01-15", { emailMe: false });
    await addReminder("meena", "Appa", "2027-01-15", { emailMe: false });
    await runAt(JAN_15_6AM);
    assert.deepEqual(await readCollection("mail"), []);
    assert.equal((await readDocument("users/meena")).lastNotified, undefined);
  });

  test("no email when the main switch is off", async () => {
    await addUser("meena", { notifyByEmail: false });
    await addReminder("meena", "Amma", "2027-01-15", { emailMe: true });
    await runAt(JAN_15_6AM);
    assert.deepEqual(await readCollection("mail"), []);
  });
});

describe("the message", () => {
  test("goes to the sign-in address, not the one in the profile", async () => {
    await addUser("meena", { email: "somebody-else@example.com" });
    await addReminder("meena", "Amma", "2027-01-15");
    await runAt(JAN_15_6AM);
    const [email] = await readCollection("mail");
    assert.deepEqual(email.to, ["meena@example.com"]);
  });

  test("names the reminder, or says how many there are", async () => {
    await addUser("one");
    await addReminder("one", "Amma", "2027-01-15", { alertMessage: "Call her" });
    await addUser("two");
    await addReminder("two", "Wedding", "2027-01-15", { occasion: "anniversary" });
    await addReminder("two", "Paati", "2027-01-15", {
      type: "tamil",
      tamilMonth: "Thai",
      tamilStar: "Rohini",
    });
    await runAt(JAN_15_6AM);
    const [{ message: one }] = await emailsTo("one@example.com");
    assert.equal(one.subject, "Today: Amma");
    assert.match(one.text, /• Amma \(Birthday\) — Call her/);
    const [{ message: two }] = await emailsTo("two@example.com");
    assert.equal(two.subject, "Today: 2 reminders");
    assert.match(two.text, /• Wedding \(Anniversary\)/);
    assert.match(two.text, /• Paati \(Thai · Rohini\)/);
  });

  test("a name can't add code to the email or a line to its subject", async () => {
    await addUser("meena");
    await addReminder("meena", "code", "2027-01-15", {
      label: "<b>Amma</b>\r\nBcc: x@example.com",
    });
    await runAt(JAN_15_6AM);
    const [{ message }] = await readCollection("mail");
    assert.equal(message.subject, "Today: <b>Amma</b> Bcc: x@example.com");
    assert.ok(message.html.includes("&lt;b&gt;Amma&lt;/b&gt;"));
    assert.ok(!message.html.includes("<b>"));
  });

  test("never has the wish or the phone number", async () => {
    await addUser("meena");
    for (const [label, by] of [["Amma", "sms"], ["Appa", "whatsapp"]]) {
      await addReminder("meena", label, "2027-01-15", {
        alertMessage: "Order a cake",
        wish: { by, phone: "+919876543210", text: "Secret wish" },
        wishDoneFor: null,
      });
    }
    await runAt(JAN_15_6AM);
    const all = await readCollection("mail");
    assert.equal(all.length, 1);
    assert.deepEqual(listed(all[0]).sort(), ["Amma", "Appa"]);
    const everything = JSON.stringify(all);
    assert.match(everything, /Order a cake/);
    assert.doesNotMatch(everything, /Secret|wish|98765|43210|sms|whatsapp/i);
  });

  test("a deleted account doesn't stop everybody else's email", async () => {
    await db.doc("users/a-deleted").set({ notifyByEmail: true });
    await addReminder("a-deleted", "Gone", "2027-01-15");
    await addUser("meena");
    await addReminder("meena", "Amma", "2027-01-15");
    await runAt(JAN_15_6AM);
    assert.deepEqual(await emailedTo("meena"), [["Amma"]]);
    assert.equal((await readCollection("mail")).length, 1);
  });
});
