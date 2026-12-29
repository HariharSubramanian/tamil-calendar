// ===========================================================================
// src/components/EarlyEmail.jsx
// "Also email me early" on the form, and under it the date of the next early email.
// `days` is 1, 3, 7, 14 or 30, or null for "Off". `reminder` is what the form has so
// far, so its date may not be known yet.
// ===========================================================================

import { useMemo } from "react";
import Field from "./Field";
import { useToday } from "../hooks/useToday";
import { formBox, formNote } from "../theme/formStyles";
import {
  EARLY_CHOICES,
  earlyDateInWords,
  nextEarlyEmail,
} from "../utils/earlyEmail";

export default function EarlyEmail({ days, onChange, reminder }) {
  const today = useToday();
  const { type, day, month, tamilMonth, tamilStar, starRepeat } = reminder;
  const note = useMemo(() => {
    if (!days) return "Gives you time to plan a gift or a visit.";
    const next = nextEarlyEmail(
      { type, day, month, tamilMonth, tamilStar, starRepeat },
      days,
      today,
    );
    if (!next) return "";
    return next.tooLate
      ? "It’s too late for an early email this time. You will still get one on the day."
      : `Next early email: ${earlyDateInWords(next.date, today)}.`;
  }, [days, today, type, day, month, tamilMonth, tamilStar, starRepeat]);

  return (
    <Field text="Also email me early">
      {(id) => (
        <>
          <select
            id={id}
            aria-describedby={`${id}-note`}
            style={formBox}
            value={days ?? ""}
            onChange={(e) => onChange(Number(e.target.value) || null)}
          >
            <option value="">Off</option>
            {EARLY_CHOICES.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
          <p id={`${id}-note`} aria-live="polite" style={formNote}>
            {note}
          </p>
        </>
      )}
    </Field>
  );
}
