// Saving, loading, editing and deleting reminders with the app's own code.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { buildOccurrences } from "../../src/utils/buildOccurrences.js";
import {
  closeApp,
  refreshOccurrences,
  reminders,
  signInAsNewUser,
} from "../support/app.js";
import {
  readCollection,
  readDocument,
  writeDocument,
} from "../support/emulators.js";

const { addReminder, deleteReminder, getReminder, listReminders } = reminders;
const { newReminderRef, updateFromLatest, updateReminder } = reminders;

const amma = {
  type: "dob",
  occasion: "birthday",
  label: "Amma",
  day: 15,
  month: 1,
  year: 1965,
  alertMessage: "Amma's birthday!",
  emailMe: true,
};
const paati = {
  type: "tamil",
  label: "Paati",
  tamilMonth: "Margazhi",
  tamilStar: "Visakam",
  starRepeat: "both",
  alertMessage: "Call Paati",
  emailMe: false,
};

let uid;
const saved = () => readCollection(`users/${uid}/reminders`);
const without = (reminder, ...fields) =>
  Object.fromEntries(
    Object.entries(reminder).filter(([name]) => !fields.includes(name)),
  );

async function add(data) {
  const ref = newReminderRef(uid);
  await addReminder(ref, data);
  return ref.id;
}

after(closeApp);

describe("reminders in the database", () => {
  before(async () => {
    ({ uid } = await signInAsNewUser());
  });

  test("a new user has none", async () => {
    assert.deepEqual(await listReminders(uid), []);
  });

  test("a saved reminder keeps every field, for both types", async () => {
    for (const data of [amma, paati]) {
      const full = { ...data, occurrences: buildOccurrences(data) };
      const id = await add(full);
      const stored = await readDocument(`users/${uid}/reminders/${id}`);
      assert.deepEqual(without(stored, "createdAt"), full);
      assert.ok(Date.parse(stored.createdAt));
      assert.deepEqual(without(await getReminder(uid, id), "createdAt"), {
        id,
        ...full,
      });
    }
  });

  test("the list shows the newest first", async () => {
    await add({ ...amma, label: "Newest" });
    const labels = (await listReminders(uid)).map((r) => r.label);
    assert.deepEqual(labels, ["Newest", "Paati", "Amma"]);
  });

  test("choosing a place for a reminder saves nothing by itself", async () => {
    const { length } = await saved();
    newReminderRef(uid);
    assert.equal((await saved()).length, length);
  });

  test("saving twice at the same place leaves one, with the latest text", async () => {
    const { length } = await saved();
    const ref = newReminderRef(uid);
    await addReminder(ref, { ...amma, label: "First try" });
    await addReminder(ref, { ...amma, label: "Second try" });
    const all = await saved();
    assert.equal(all.length, length + 1);
    assert.equal(all.find((r) => r.id === ref.id).label, "Second try");
  });

  test("an edit changes only that reminder and only those fields", async () => {
    const id = await add(amma);
    const others = (await saved()).filter((r) => r.id !== id);
    await updateReminder(uid, id, { label: "Amma 60", emailMe: false });
    const stored = await readDocument(`users/${uid}/reminders/${id}`);
    assert.deepEqual(without(stored, "createdAt", "updatedAt"), {
      ...amma,
      label: "Amma 60",
      emailMe: false,
    });
    assert.ok(Date.parse(stored.updatedAt));
    assert.deepEqual((await saved()).filter((r) => r.id !== id), others);
  });

  test("a delete removes only that reminder", async () => {
    const id = await add(amma);
    const others = (await saved()).filter((r) => r.id !== id);
    await deleteReminder(uid, id);
    assert.equal(await getReminder(uid, id), null);
    assert.deepEqual(await saved(), others);
  });

  test("editing a reminder deleted elsewhere fails and doesn't bring it back", async () => {
    const id = await add(amma);
    await deleteReminder(uid, id);
    await assert.rejects(updateReminder(uid, id, { label: "Ghost" }));
    assert.equal(await getReminder(uid, id), null);
    await updateFromLatest(uid, id, () => ({ label: "Ghost" }));
    assert.equal(await getReminder(uid, id), null);
  });
});

describe("correcting the stored email dates", () => {
  before(async () => {
    ({ uid } = await signInAsNewUser());
  });

  test("wrong or missing dates are corrected and nothing else changes", async () => {
    const path = (id) => `users/${uid}/reminders/${id}`;
    const old = without(amma, "emailMe"); // saved before v1.5.0
    const right = buildOccurrences(old);
    await writeDocument(path("wrong"), { ...old, occurrences: ["2099-01-01"] });
    await writeDocument(path("missing"), old);
    await writeDocument(path("right"), { ...old, occurrences: right });

    await refreshOccurrences(uid, await saved());

    for (const id of ["wrong", "missing", "right"]) {
      const stored = await readDocument(path(id));
      assert.deepEqual(without(stored, "updatedAt"), { ...old, occurrences: right });
      assert.equal(Boolean(stored.updatedAt), id !== "right", id);
    }
  });

  test("an edit made after the page loaded is not undone", async () => {
    const path = `users/${uid}/reminders/edited`;
    await writeDocument(path, { ...amma, occurrences: [] });
    const loadedEarlier = await saved();
    const edited = { ...amma, label: "Edited", day: 20 };
    await writeDocument(path, { ...edited, occurrences: [] });

    await refreshOccurrences(uid, loadedEarlier);

    const stored = await readDocument(path);
    assert.equal(stored.label, "Edited");
    assert.deepEqual(stored.occurrences, buildOccurrences(edited));
  });
});
