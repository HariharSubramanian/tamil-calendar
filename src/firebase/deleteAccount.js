// ===========================================================================
// src/firebase/deleteAccount.js
// Deletes everything saved for a user, and then the account itself. It is safe to
// run again after a failure: whatever is already gone is simply not there.
// ===========================================================================

import { deleteUser, reload } from "firebase/auth";
import {
  collection,
  doc,
  getCountFromServer,
  getDocsFromServer,
  runTransaction,
} from "firebase/firestore";
import { whileDeletingAccount } from "./accountLock";
import { db } from "./config";

const AT_ONCE = 400; // Firestore allows 500 changes in one transaction

// What Firebase says when the account no longer exists.
const ACCOUNT_GONE = "auth/user-token-expired";

// `birthdays` was used by the first version of the app.
const COLLECTIONS = ["reminders", "birthdays"];

// The user whose account we have tried to delete. The answer can get lost on the
// way back, so a failure doesn't always mean the account is still there.
let triedFor = null;

// Not sorted: sorting by createdAt would leave out reminders that don't have it.
async function findAll(collections) {
  const found = await Promise.all(collections.map((c) => getDocsFromServer(c)));
  return found.flatMap((snap) => snap.docs.map((d) => d.ref));
}

// Only a count, because reading the same list again right after deleting it is
// very slow: Firebase then asks about every missing one separately.
async function anyLeft(collections) {
  const counts = await Promise.all(
    collections.map((c) => getCountFromServer(c)),
  );
  return counts.some((snap) => snap.data().count > 0);
}

// A transaction fails without a connection. A batch would wait silently.
function deleteTogether(refs) {
  return runTransaction(db, async (transaction) => {
    refs.forEach((ref) => transaction.delete(ref));
  });
}

async function deleteEverything(user) {
  const collections = COLLECTIONS.map((name) =>
    collection(db, "users", user.uid, name),
  );
  do {
    const refs = await findAll(collections);
    for (let i = 0; i < refs.length; i += AT_ONCE) {
      await deleteTogether(refs.slice(i, i + AT_ONCE));
    }
    // Another device may have added one in the meantime.
  } while (await anyLeft(collections));
  await deleteTogether([doc(db, "users", user.uid)]);
  triedFor = user.uid;
  await deleteUser(user);
}

export async function deleteAccount(user) {
  try {
    await whileDeletingAccount(user.uid, () => deleteEverything(user));
  } catch (e) {
    if (triedFor === user.uid && e.code === ACCOUNT_GONE) return;
    throw e;
  }
}

// Did an earlier try delete the account after all? Google then calls the right
// account a different one, because there is nothing left to compare it with.
export async function isAlreadyDeleted(user) {
  if (triedFor !== user.uid) return false;
  try {
    await reload(user);
    return false;
  } catch (e) {
    return e.code === ACCOUNT_GONE;
  }
}
