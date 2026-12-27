// The database rules (firestore.rules): who may read and write what.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { deleteApp, initializeApp } from "firebase/app";
import {
  addDoc,
  collection,
  collectionGroup,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setDoc,
  setLogLevel,
  updateDoc,
} from "firebase/firestore";
import { DEMO_PROJECT, FIRESTORE_PORT } from "../support/demoProject.js";
import { readDocument, writeDocument } from "../support/emulators.js";

const apps = [];

// A connection to the database as this user, or signed out with no user.
function databaseAs(uid) {
  const app = initializeApp({ projectId: DEMO_PROJECT }, uid ?? "signed out");
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(
    db,
    "127.0.0.1",
    FIRESTORE_PORT,
    uid ? { mockUserToken: { sub: uid } } : {},
  );
  return db;
}

const refused = (promise) =>
  assert.rejects(promise, (e) => e.code === "permission-denied");

const OWNER = `owner-${Date.now()}`;
const PROFILE = `users/${OWNER}`;
const REMINDER = `${PROFILE}/reminders/amma`;
const owner = databaseAs(OWNER);
const others = {
  "another signed-in user": databaseAs(`other-${Date.now()}`),
  "somebody signed out": databaseAs(null),
};

before(async () => {
  setLogLevel("silent"); // refusals are expected here
  await writeDocument(PROFILE, { notifyByEmail: true });
  await writeDocument(REMINDER, { label: "Amma" });
  await writeDocument("mail/waiting", { to: ["amma@example.com"] });
});
after(() => Promise.all(apps.map(deleteApp)));

describe("a user's own data", () => {
  test("can be read, added, changed and deleted", async () => {
    assert.equal((await getDoc(doc(owner, PROFILE))).data().notifyByEmail, true);
    const mine = collection(owner, PROFILE, "reminders");
    const added = await addDoc(mine, { label: "Appa" });
    await updateDoc(added, { label: "Thatha" });
    assert.equal((await getDocs(mine)).size, 2);
    await deleteDoc(added);
    assert.equal((await getDocs(mine)).size, 1);
  });
});

for (const [who, db] of Object.entries(others)) {
  describe(who, () => {
    test("can't read the profile or the reminders", async () => {
      await refused(getDoc(doc(db, PROFILE)));
      await refused(getDoc(doc(db, REMINDER)));
      await refused(getDocs(collection(db, PROFILE, "reminders")));
      await refused(getDocs(collection(db, "users")));
      await refused(getDocs(collectionGroup(db, "reminders")));
    });

    test("can't add, change or delete anything", async () => {
      await refused(updateDoc(doc(db, PROFILE), { notifyByEmail: false }));
      await refused(setDoc(doc(db, REMINDER), { label: "Changed" }));
      await refused(addDoc(collection(db, PROFILE, "reminders"), { label: "X" }));
      await refused(deleteDoc(doc(db, REMINDER)));
      await refused(deleteDoc(doc(db, PROFILE)));
      assert.deepEqual(await readDocument(PROFILE), { notifyByEmail: true });
      assert.deepEqual(await readDocument(REMINDER), { label: "Amma" });
    });
  });
}

describe("email queue and everything else", () => {
  for (const [who, db] of Object.entries({ "the owner": owner, ...others })) {
    test(`${who} can't use the mail collection`, async () => {
      const waiting = doc(db, "mail/waiting");
      await refused(getDoc(waiting));
      await refused(getDocs(collection(db, "mail")));
      await refused(addDoc(collection(db, "mail"), { to: ["x@example.com"] }));
      await refused(updateDoc(waiting, { to: ["x@example.com"] }));
      await refused(deleteDoc(waiting));
      assert.deepEqual(await readDocument("mail/waiting"), {
        to: ["amma@example.com"],
      });
    });

    test(`${who} can't use a collection the app doesn't have`, async () => {
      await refused(getDoc(doc(db, "festivals/pongal")));
      await refused(setDoc(doc(db, "festivals/pongal"), { name: "Pongal" }));
    });
  }
});
