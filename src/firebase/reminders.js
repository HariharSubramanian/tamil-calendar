// ===========================================================================
// src/firebase/reminders.js
// PERSISTENCE ONLY — read/write reminder records in Firestore.
// A reminder has a TYPE: "dob" or "tamil".
//   dob:   { type:'dob', occasion, label, day, month, year(optional), alertMessage }
//   tamil: { type:'tamil', label, tamilMonth, tamilStar, starRepeat, alertMessage }
//          starRepeat: 'first' | 'second' | 'both' (missing = 'second')
//   both:  { emailMe: true | false } (missing = true, so test `!== false`)
//          earlyDays: null | 1 | 3 | 7 | 14 | 30, for an early email too (missing = null)
//          wish: null | { by: 'whatsapp' | 'sms', phone: '+919876543210' | null, text }
//                (missing = null). Always replace it whole.
//          wishHidden: null | { v: 1, iv, data }, the same wish, locked (missing = null).
//                A save that changes the wish must name both fields: an update keeps
//                the ones it doesn't name. See utils/savedWish.js and wishKey.js.
//          wishDoneFor: null | '2027-10-09', the date whose wish was marked as sent
// We store the DEFINITION (not a fixed date) so it recurs every year forever.
//
// Every write is a transaction. Without a connection a transaction fails, so the
// page can say so. addDoc, updateDoc and deleteDoc would wait silently instead,
// and could still send the change later, after the user had tried again.
// ===========================================================================

import { reload } from "firebase/auth";
import {
  collection,
  getDoc,
  getDocsFromServer,
  doc,
  runTransaction,
  serverTimestamp,
  query,
  orderBy,
  setLogLevel,
} from "firebase/firestore";
import { whileAccountStays } from "./accountLock";
import { auth, db } from "./config";

// When a save fails, Firestore's own warning would write the whole reminder in the
// browser's console, with the phone number and the wish. Errors have no such data.
setLogLevel("error");

// A place for one new reminder. Nothing is saved until addReminder is called.
export function newReminderRef(uid) {
  return doc(collection(db, "users", uid, "reminders"));
}

// Add a new reminder at `ref`. Trying again must use the same `ref`: if the first
// try did reach the server, it is replaced instead of being added twice.
//
// With no profile, the account may have been deleted on another device. reload()
// then fails, so nothing is saved for an account that is gone. It is outside the
// transaction because Firestore breaks on a sign-in error inside one.
export async function addReminder(ref, data) {
  const profileRef = ref.parent.parent;
  const save = (needsProfile) =>
    runTransaction(db, async (transaction) => {
      const profile = await transaction.get(profileRef);
      if (needsProfile && !profile.exists()) return false;
      transaction.set(ref, { ...data, createdAt: serverTimestamp() });
      return true;
    });
  await whileAccountStays(profileRef.id, async () => {
    if (await save(true)) return;
    await reload(auth.currentUser);
    await save(false);
  });
}

// List all reminders (most recently added first). Always from the server: with no
// connection, getDocs would return an empty list instead of an error.
export async function listReminders(uid) {
  const q = query(
    collection(db, "users", uid, "reminders"),
    orderBy("createdAt", "desc"),
  );
  const snap = await getDocsFromServer(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Get a single reminder by id (for editing).
export async function getReminder(uid, id) {
  const snap = await getDoc(doc(db, "users", uid, "reminders", id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Update an existing reminder. `data` replaces the editable fields.
export async function updateReminder(uid, id, data) {
  const ref = doc(db, "users", uid, "reminders", id);
  return runTransaction(db, async (transaction) => {
    transaction.update(ref, { ...data, updatedAt: serverTimestamp() });
  });
}

// Update a reminder from its latest saved copy. `getChanges` receives that copy
// and returns the fields to change, or null to change nothing. If the reminder is
// edited at the same moment, Firestore runs this again with the edited copy.
export async function updateFromLatest(uid, id, getChanges) {
  const ref = doc(db, "users", uid, "reminders", id);
  return runTransaction(db, async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) return;
    const changes = getChanges(snap.data());
    if (changes) {
      transaction.update(ref, { ...changes, updatedAt: serverTimestamp() });
    }
  });
}

// Delete one reminder.
export async function deleteReminder(uid, id) {
  const ref = doc(db, "users", uid, "reminders", id);
  return runTransaction(db, async (transaction) => {
    transaction.delete(ref);
  });
}
