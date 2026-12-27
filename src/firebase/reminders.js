// ===========================================================================
// src/firebase/reminders.js
// PERSISTENCE ONLY — read/write reminder records in Firestore.
// A reminder has a TYPE: "dob" or "tamil".
//   dob:   { type:'dob', occasion, label, day, month, year(optional), alertMessage }
//   tamil: { type:'tamil', label, tamilMonth, tamilStar, starRepeat, alertMessage }
//          starRepeat: 'first' | 'second' | 'both' (missing = 'second')
//   both:  { emailMe: true | false } (missing = true, so test `!== false`)
// We store the DEFINITION (not a fixed date) so it recurs every year forever.
//
// Every write is a transaction. Without a connection a transaction fails, so the
// page can say so. addDoc, updateDoc and deleteDoc would wait silently instead,
// and could still send the change later, after the user had tried again.
// ===========================================================================

import {
  collection,
  getDoc,
  getDocsFromServer,
  doc,
  runTransaction,
  serverTimestamp,
  query,
  orderBy,
} from "firebase/firestore";
import { db } from "./config";

// A place for one new reminder. Nothing is saved until addReminder is called.
export function newReminderRef(uid) {
  return doc(collection(db, "users", uid, "reminders"));
}

// Add a new reminder at `ref`. Trying again must use the same `ref`: if the first
// try did reach the server, it is replaced instead of being added twice.
export async function addReminder(ref, data) {
  return runTransaction(db, async (transaction) => {
    transaction.set(ref, { ...data, createdAt: serverTimestamp() });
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
