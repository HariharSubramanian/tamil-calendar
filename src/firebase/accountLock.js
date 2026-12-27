// ===========================================================================
// src/firebase/accountLock.js
// Keeps other tabs of this browser from saving something new while the account is
// being deleted. A tab that wants to waits until the deletion has ended, and then
// finds the account gone. If a tab closes, its lock goes with it.
//
// This can't reach other devices, or browsers without the Web Locks API.
// ===========================================================================

const GIVE_UP_AFTER_MS = 20000;

// The limit is only for waiting, not for the work. AbortSignal.timeout() would be
// shorter, but iOS 15 and Chrome before 103 have locks without having that.
async function withLock(uid, mode, work) {
  const locks = globalThis.navigator?.locks;
  if (!locks) return work();
  const waiting = new AbortController();
  const timer = setTimeout(() => waiting.abort(), GIVE_UP_AFTER_MS);
  try {
    return await locks.request(
      `ninaivootal-account-${uid}`,
      { mode, signal: waiting.signal },
      () => {
        clearTimeout(timer);
        return work();
      },
    );
  } finally {
    clearTimeout(timer);
  }
}

export const whileDeletingAccount = (uid, work) =>
  withLock(uid, "exclusive", work);

export const whileAccountStays = (uid, work) => withLock(uid, "shared", work);
