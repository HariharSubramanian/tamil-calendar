// ===========================================================================
// src/firebase/wishKey.js
// Opens and locks saved wishes with the user's own key, which the function getMyKey
// gives. The key stays in the memory of this page: never store it or log it.
//
// A kept key only opens wishes. Every save asks again, because the answer also says
// whether hiding is on for this user, and that can change while a page is open.
//
// `firebase/functions` is not loaded later with import(): after a release, a page that
// is still open would ask for a file that is gone.
// ===========================================================================

import { onAuthStateChanged } from "firebase/auth";
import { getFunctions, httpsCallable } from "firebase/functions";
import { hideWish, openWish, readKey } from "../utils/wishLock";
import app, { auth } from "./config";

const GIVE_UP_AFTER_MS = 15000;

const getMyKey = httpsCallable(getFunctions(app, "asia-south1"), "getMyKey");

let kept = null; // { uid, key }, the last good answer
let signIns = 0; // goes up when somebody else signs in, or the user signs out
let lastUid;
onAuthStateChanged(auth, (user) => {
  if (user?.uid === lastUid) return;
  lastUid = user?.uid;
  signIns++;
  kept = null;
});

function checkUser(uid) {
  if (auth.currentUser?.uid !== uid) throw new Error("Somebody else is signed in");
}

// Firebase's own time limit doesn't count the time it needs to renew the sign-in.
async function withLimit(work) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("The wish key did not come in time")),
      GIVE_UP_AFTER_MS,
    );
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

// { key, hide } for this user, or an error.
async function askForKey(uid) {
  checkUser(uid);
  const signIn = signIns;
  const { data } = await withLimit(getMyKey());
  if (typeof data?.key !== "string" || typeof data.hide !== "boolean") {
    throw new Error("The wish key has an unknown form");
  }
  const key = await readKey(data.key);
  checkUser(uid);
  if (signIn !== signIns) throw new Error("Somebody else has signed in");
  kept = { uid, key };
  return { key, hide: data.hide };
}

// A hidden wish as { by, phone, text }.
export async function openSavedWish(uid, id, hidden) {
  const { key } = kept?.uid === uid ? kept : await askForKey(uid);
  let wish;
  try {
    wish = await openWish(key, uid, id, hidden);
  } catch {
    kept = null; // so that trying again asks for a new one
    // Without the error's own text, which could have a part of the wish in it.
    throw new Error("The wish could not be opened");
  }
  checkUser(uid);
  return wish;
}

// Both fields to save for a new or changed wish. Save them straight afterwards: the
// last thing this does is to check who is signed in.
export async function lockForSaving(uid, id, wish) {
  const { key, hide } = await askForKey(uid);
  const fields = hide
    ? { wish: null, wishHidden: await hideWish(key, uid, id, wish) }
    : { wish, wishHidden: null };
  checkUser(uid);
  return fields;
}
