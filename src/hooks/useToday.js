// ===========================================================================
// src/hooks/useToday.js
// Today's date, kept up to date. An app left open overnight would otherwise go
// on showing yesterday's countdowns. Checks once a minute, and straight away
// when the user comes back to the app.
//
// The Date stays the same object all day, so it is safe in dependency lists.
// ===========================================================================

import { useEffect, useMemo, useState } from "react";
import { parseIso, toIso } from "../utils/reminderDates.js";

const CHECK_EVERY_MS = 60 * 1000;

export function useToday() {
  const [iso, setIso] = useState(() => toIso(new Date()));

  useEffect(() => {
    const check = () => setIso(toIso(new Date()));
    const timer = setInterval(check, CHECK_EVERY_MS);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return useMemo(() => parseIso(iso), [iso]);
}
