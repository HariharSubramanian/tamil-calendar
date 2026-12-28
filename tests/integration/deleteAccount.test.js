// "Delete my account" with the app's own code, against the local emulators.
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { reauthenticateWithCredential } from "firebase/auth";
import { deleteDoc, disableNetwork, doc, enableNetwork } from "firebase/firestore";
import {
  accounts,
  auth,
  closeApp,
  db,
  googleCredential,
  profiles,
  refreshOccurrences,
  reminders,
  signInAsNewUser,
} from "../support/app.js";
import {
  accountExists,
  deleteAccountElsewhere,
  readCollection,
  readDocument,
  writeDocument,
  writeDocuments,
} from "../support/emulators.js";

const { deleteAccount, isAlreadyDeleted } = accounts;

let user;
const amma = { type: "dob", occasion: "birthday", label: "Amma", day: 15, month: 1 };
const listOf = (uid, name, count, data = { ...amma, createdAt: new Date() }) =>
  Array.from({ length: count }, (_, i) => [`users/${uid}/${name}/r${i}`, data]);
const reject = (code) => async () => {
  throw Object.assign(new Error(code), { code });
};

async function newUser() {
  const person = await signInAsNewUser();
  await profiles.upsertUserProfile(person);
  return person;
}

async function expectAllGone({ uid }) {
  assert.deepEqual(await readCollection(`users/${uid}/reminders`), []);
  assert.deepEqual(await readCollection(`users/${uid}/birthdays`), []);
  assert.equal(await readDocument(`users/${uid}`), null);
  assert.equal(await accountExists(uid), false);
}

beforeEach(async () => {
  user = await newUser();
});
after(closeApp);

describe("deleting an account", () => {
  for (const count of [0, 3, 1200]) {
    test(`with ${count} reminders`, async () => {
      await writeDocuments(listOf(user.uid, "reminders", count));
      const saved = await readCollection(`users/${user.uid}/reminders`);
      assert.equal(saved.length, count);
      await deleteAccount(user);
      await expectAllGone(user);
      assert.equal(auth.currentUser, null);
    });
  }

  test("also finds a reminder without createdAt, and old birthdays", async () => {
    await writeDocuments([
      ...listOf(user.uid, "reminders", 1, amma),
      ...listOf(user.uid, "birthdays", 2, { name: "Appa" }),
    ]);
    await deleteAccount(user);
    await expectAllGone(user);
  });

  test("with wishes and phone numbers", async () => {
    const wish = { by: "sms", phone: "+919876543210", text: "Hi" };
    await writeDocuments(
      listOf(user.uid, "reminders", 3, { ...amma, wish, wishDoneFor: "2027-01-15" }),
    );
    assert.deepEqual((await readCollection(`users/${user.uid}/reminders`))[0].wish, wish);
    await deleteAccount(user);
    await expectAllGone(user);
  });

  test("leaves everybody else's data alone", async () => {
    const other = `other-${Date.now()}`;
    await writeDocument(`users/${other}`, { notifyByEmail: true });
    await writeDocuments([
      ...listOf(other, "reminders", 2, amma),
      ...listOf(other, "birthdays", 1, amma),
      ...listOf(user.uid, "reminders", 2, amma),
    ]);
    await deleteAccount(user);
    await expectAllGone(user);
    assert.deepEqual(await readDocument(`users/${other}`), { notifyByEmail: true });
    assert.equal((await readCollection(`users/${other}/reminders`)).length, 2);
    assert.equal((await readCollection(`users/${other}/birthdays`)).length, 1);
  });

  test("the same person can start again with an empty account", async () => {
    await writeDocuments(listOf(user.uid, "reminders", 1));
    await deleteAccount(user);
    const again = await newUser();
    assert.notEqual(again.uid, user.uid);
    assert.deepEqual(await reminders.listReminders(again.uid), []);
  });
});

test("a different Google account is refused, and nothing is deleted", async () => {
  await writeDocuments(listOf(user.uid, "reminders", 1));
  const stranger = `stranger-${Date.now()}`;
  await assert.rejects(
    reauthenticateWithCredential(user, googleCredential(stranger)),
    { code: "auth/user-mismatch" },
  );
  assert.equal(auth.currentUser.uid, user.uid);
  assert.equal(await accountExists(user.uid), true);
  assert.equal((await readCollection(`users/${user.uid}/reminders`)).length, 1);
  assert.equal(await isAlreadyDeleted(user), false);
});

describe("trying again after a failure", () => {
  beforeEach(() => writeDocuments(listOf(user.uid, "reminders", 3)));

  test("without a connection nothing is deleted, then everything is", async () => {
    await disableNetwork(db);
    try {
      await assert.rejects(deleteAccount(user));
    } finally {
      await enableNetwork(db);
    }
    assert.equal((await readCollection(`users/${user.uid}/reminders`)).length, 3);
    assert.ok(await readDocument(`users/${user.uid}`));
    await deleteAccount(user);
    await expectAllGone(user);
  });

  for (const code of ["auth/network-request-failed", "auth/requires-recent-login"]) {
    test(`${code} at the last step`, async () => {
      user.delete = reject(code);
      await assert.rejects(deleteAccount(user), { code });
      assert.equal(await accountExists(user.uid), true);
      assert.equal(await isAlreadyDeleted(user), false);
      delete user.delete;
      await deleteAccount(user);
      await expectAllGone(user);
    });
  }

  test("the account was deleted, but the answer got lost", async () => {
    user.delete = async () => {
      await deleteAccountElsewhere(user.uid);
      await reject("auth/network-request-failed")();
    };
    await assert.rejects(deleteAccount(user));
    delete user.delete;
    await deleteAccount(user); // counts as deleted, not as an error
    await expectAllGone(user);
    assert.equal(auth.currentUser, null);
  });

  test("the answer got lost, and the user starts from the beginning", async () => {
    user.delete = async () => {
      await deleteAccountElsewhere(user.uid);
      await reject("auth/network-request-failed")();
    };
    await assert.rejects(deleteAccount(user));
    assert.equal(await isAlreadyDeleted(user), true);
  });
});

// A page still open somewhere else, with a sign-in that Firestore still accepts.
describe("after the account was deleted on another device", () => {
  before(() => (console.error = () => {}));

  test("an open page can't bring the profile or a reminder back", async () => {
    const { uid } = user;
    await writeDocuments(listOf(uid, "reminders", 1));
    const loadedEarlier = await reminders.listReminders(uid);
    await deleteAccountElsewhere(uid);
    await deleteDoc(doc(db, "users", uid, "reminders", "r0"));
    await deleteDoc(doc(db, "users", uid));

    await refreshOccurrences(uid, loadedEarlier);
    await assert.rejects(reminders.updateReminder(uid, "r0", { label: "X" }));
    await assert.rejects(profiles.setNotifyByEmail(uid, true));
    await assert.rejects(
      reminders.addReminder(reminders.newReminderRef(uid), amma),
      { code: "auth/user-token-expired" },
    );
    assert.equal(auth.currentUser, null); // and it is signed out
    await assert.rejects(profiles.upsertUserProfile(user));
    await expectAllGone(user);
  });
});
