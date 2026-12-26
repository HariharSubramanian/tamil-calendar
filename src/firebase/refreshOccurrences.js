// ===========================================================================
// src/firebase/refreshOccurrences.js
// Keeps the email dates stored on each reminder correct. Runs quietly after the
// calendar or the reminders list has loaded: it adds dates as old ones pass,
// and replaces any that an earlier version worked out wrongly.
// ===========================================================================

import { updateFromLatest } from "./reminders";
import { correctedOccurrences } from "../utils/buildOccurrences.js";

function occurrencesToSave(reminder) {
  const occurrences = correctedOccurrences(reminder);
  return occurrences && { occurrences };
}

export async function refreshOccurrences(uid, reminders) {
  for (const reminder of reminders) {
    try {
      if (!occurrencesToSave(reminder)) continue;
      // The user may have edited this reminder since the page loaded, so the
      // dates are worked out again from the latest saved copy.
      await updateFromLatest(uid, reminder.id, occurrencesToSave);
    } catch (e) {
      // One bad reminder must not stop the rest. The next visit tries again.
      console.error("Could not refresh the dates of", reminder.id, e);
    }
  }
}
