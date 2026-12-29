// ===========================================================================
// src/components/WishBox.jsx
// "Wishes to send", at the top of the calendar and of the Reminders page. `wishes`
// comes from wishesDue(). `onNotSent` takes back "sent"; only the Reminders page
// shows wishes marked as sent, so only that page has it.
// ===========================================================================

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import Button from "./Button";
import { COLORS, REMINDER } from "../theme/colors";
import { occasionName, whenItIs } from "../utils/wishDates";

export default function WishBox({ wishes, onNotSent }) {
  if (wishes.length === 0) return null;
  return (
    <section
      className="wishes"
      aria-labelledby="wishes-title"
      style={{
        background: COLORS.tint,
        border: `1px solid ${REMINDER.line}`,
        borderRadius: "12px",
        padding: "10px 14px 12px",
      }}
    >
      <h2
        id="wishes-title"
        style={{ fontSize: "16px", fontWeight: 600, color: COLORS.heading }}
      >
        Wishes to send
      </h2>
      <ul>
        {wishes.map((wish) => (
          <WishRow key={wish.r.id} {...wish} onNotSent={onNotSent} />
        ))}
      </ul>
    </section>
  );
}

function WishRow({ r, date, days, sent, onNotSent }) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const sendLink = useRef(null);
  const moveFocus = useRef(false);

  // "Not sent yet" is gone after it is pressed, so the focus moves to "Send wish".
  useEffect(() => {
    if (sent || !moveFocus.current) return;
    moveFocus.current = false;
    sendLink.current?.focus();
  }, [sent]);

  async function takeBack() {
    setFailed(false);
    setSaving(true);
    try {
      moveFocus.current = true;
      await onNotSent(r.id);
    } catch (e) {
      console.error(e);
      moveFocus.current = false;
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="wish-row" style={{ borderColor: REMINDER.line }}>
      <div className="wish-row-text user-text">
        <div style={{ fontWeight: 600, fontSize: "15px" }}>{r.label}</div>
        <div style={{ fontSize: "14px", color: COLORS.tintText }}>
          {occasionName(r)} {whenItIs(days)}
        </div>
      </div>
      <div className="wish-row-buttons">
        {sent ? (
          <>
            <span
              style={{
                display: "flex",
                alignItems: "center",
                gap: "4px",
                fontSize: "14px",
                fontWeight: 600,
                color: COLORS.tintText,
              }}
            >
              <Check size={18} aria-hidden="true" />
              Sent
            </span>
            <Button
              aria-label={`Not sent yet: ${r.label}`}
              onClick={takeBack}
              disabled={saving}
              style={{ color: COLORS.primaryText, padding: "8px 12px" }}
            >
              {saving ? "Saving…" : "Not sent yet"}
            </Button>
          </>
        ) : (
          <Button
            kind="main"
            ref={sendLink}
            to={`/reminders/wish/${r.id}?for=${date}`}
            state={{ openedInApp: true }}
            aria-label={`Send wish: ${r.label}`}
          >
            Send wish
          </Button>
        )}
      </div>
      {failed && (
        <p
          role="alert"
          style={{ width: "100%", fontSize: "14px", color: COLORS.dangerText }}
        >
          Could not save. Please check your connection and try again.
        </p>
      )}
    </li>
  );
}
