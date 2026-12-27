// ===========================================================================
// src/firebase/accountLock.js
// Keeps other tabs of this browser from saving something new while the account is
// being deleted. A tab that wants to waits until the deletion has ended, and then
// finds the account gone. If a tab closes, its lock goes with it.
//
// This can't reach other devices, or browsers without the Web Locks API.
// ===========================================================================

const GIVE_UP_AFTER_MS = 20000;

function withLock(uid, mode, work) {
  const locks = globalThis.navigator?.locks;
  if (!locks) return work();
  const signal = AbortSignal.timeout(GIVE_UP_AFTER_MS); // only while waiting
  return locks.request(`ninaivootal-account-${uid}`, { mode, signal }, work);
}

export const whileDeletingAccount = (uid, work) =>
  withLock(uid, "exclusive", work);

export const whileAccountStays = (uid, work) => withLock(uid, "shared", work);
