// ===========================================================================
// src/hooks/useOpenedWish.js
// Opens the hidden wish of a reminder for a page: { wish, failed, tryAgain }. `wish` is
// null until it is open. `hidden` is what wishToOpen() gives; with null, nothing is
// opened and no key is asked for.
// ===========================================================================

import { useEffect, useState } from "react";
import { openSavedWish } from "../firebase/wishKey";

export function useOpenedWish(uid, id, hidden) {
  const [tries, setTries] = useState(0);
  // What came of it, and for which wish: an answer for another one doesn't count.
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!hidden) return;
    let isWanted = true;
    const finish = (outcome) => {
      if (isWanted) setResult({ uid, hidden, ...outcome });
    };
    openSavedWish(uid, id, hidden)
      .then((wish) => finish({ wish }))
      .catch((e) => {
        console.error(e);
        finish({ failed: true });
      });
    return () => {
      isWanted = false;
    };
  }, [uid, id, hidden, tries]);

  const now = hidden && result?.hidden === hidden && result.uid === uid ? result : null;
  return {
    wish: now?.wish ?? null,
    failed: Boolean(now?.failed),
    tryAgain() {
      setResult(null);
      setTries((count) => count + 1);
    },
  };
}
