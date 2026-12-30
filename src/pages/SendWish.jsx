// ===========================================================================
// src/pages/SendWish.jsx
// Sends a saved wish: /reminders/wish/<reminder id>?for=<date>
// It only opens WhatsApp or SMS with the wish typed; the user presses Send there.
// "Yes, I’ve sent it" marks the wish of that date as done (`wishDoneFor`).
// When it can be opened is in utils/wishDates.js.
// ===========================================================================

import { useEffect, useRef, useState } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Check, Copy, ExternalLink } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { getReminder, updateReminder } from "../firebase/reminders";
import { useOpenedWish } from "../hooks/useOpenedWish";
import { useToday } from "../hooks/useToday";
import { dateWithoutYear } from "../utils/fullDate";
import { parseIso } from "../utils/reminderDates";
import { hasWish, wishToOpen } from "../utils/savedWish";
import { occasionName, whenItIs, wishDue } from "../utils/wishDates";
import { forgetDraft, keepDraft, readDraft } from "../utils/wishDraft";
import { deviceKind, smsLink, whatsAppLink } from "../utils/wishLinks";
import Button from "../components/Button";
import LoadError from "../components/LoadError";
import Note from "../components/Note";
import Page from "../components/Page";
import WishNotOpen from "../components/WishNotOpen";
import WishText from "../components/WishText";
import { COLORS } from "../theme/colors";
import { formNote, formProblem } from "../theme/formStyles";

const COPIED_MS = 2000;

// The key starts the page again for another reminder or date.
export default function SendWish() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const date = params.get("for");
  return <WishPage key={`${id} ${date}`} id={id} date={date} />;
}

function WishPage({ id, date }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const today = useToday();
  const [reminder, setReminder] = useState(undefined); // null: it is gone
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  // Whether this page is still open, so it goes back only once.
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  useEffect(() => {
    getReminder(user.uid, id)
      .then(setReminder)
      .catch((e) => {
        console.error(e);
        setLoadFailed(true);
      });
  }, [user, id]);

  // To the page the user came from. Opened from an address, there is none.
  function goBack() {
    if (!isOpen.current) return;
    isOpen.current = false;
    if (state?.openedInApp) navigate(-1);
    else navigate("/reminders/list", { replace: true });
  }

  async function markAsSent() {
    setSaving(true);
    try {
      await updateReminder(user.uid, id, { wishDoneFor: date });
      forgetDraft(id);
      goBack();
    } finally {
      setSaving(false);
    }
  }

  const due = reminder && wishDue(reminder, today);
  let problem = "";
  if (reminder === null) problem = "This reminder no longer exists.";
  else if (reminder && !hasWish(reminder)) {
    problem = "This reminder has no wish to send.";
  } else if (reminder && due?.date !== date) {
    problem =
      "This wish can’t be sent now. You can send it from the day before until 3 days after the date.";
  }
  const canSend = Boolean(due && !problem);
  const opened = useOpenedWish(user.uid, id, canSend ? wishToOpen(reminder) : null);
  const wish = canSend ? reminder.wish || opened.wish : null;

  if (loadFailed) {
    return (
      <Page>
        <LoadError
          message="Could not load this wish. Please check your connection and try again."
          onClose={goBack}
        />
      </Page>
    );
  }

  return (
    <Page>
      {/* Closing before the end would show the wish as not sent on the list. */}
      <Button onClick={goBack} disabled={saving}>
        ✕ Close
      </Button>
      {reminder === undefined && <p style={formNote}>Loading…</p>}
      {problem && (
        <>
          <p style={{ fontSize: "15px", margin: "16px 0" }}>{problem}</p>
          <Button kind="main" to="/reminders/list">
            Go to Reminders
          </Button>
        </>
      )}
      {canSend && !wish && (
        <div style={{ marginTop: "16px" }}>
          <WishNotOpen failed={opened.failed} onTryAgain={opened.tryAgain} />
        </div>
      )}
      {wish && (
        <Wish
          reminder={reminder}
          wish={wish}
          due={due}
          saving={saving}
          onSent={markAsSent}
        />
      )}
    </Page>
  );
}

// `wish` is the readable wish, also when it is saved hidden: drafts are compared with it.
function Wish({ reminder, wish, due, saving, onSent }) {
  const { id, label } = reminder;
  const { date, days, sent } = due;
  const [text, setText] = useState(
    () => readDraft(id, date, wish.text) ?? wish.text,
  );
  const [saveFailed, setSaveFailed] = useState(false);

  const isSms = wish.by === "sms";
  const device = deviceKind(navigator);
  const canOpen = !isSms || device !== "laptop";
  const isEmpty = !text.trim();

  function change(newText) {
    setText(newText);
    keepDraft(id, date, wish.text, newText);
  }

  async function pressSent() {
    setSaveFailed(false);
    try {
      await onSent();
    } catch (e) {
      console.error(e);
      setSaveFailed(true);
    }
  }

  // A real link, so that the browser opens it straight from the tap.
  const link = isSms
    ? { href: smsLink(wish.phone, text, device === "apple") }
    : {
        href: whatsAppLink(wish.phone, text),
        target: "_blank",
        rel: "noopener noreferrer",
      };
  const wide = { width: "100%", fontSize: "16px" };

  return (
    <>
      <h2
        className="user-text"
        style={{ fontSize: "20px", fontWeight: 600, marginTop: "12px" }}
      >
        {label}’s {occasionName(reminder).toLowerCase()} {whenItIs(days)}
      </h2>
      <p style={{ fontSize: "15px", color: COLORS.textMuted }}>
        {dateWithoutYear(parseIso(date))}
      </p>
      {days === 1 && <Note>To wish on the day, come back tomorrow.</Note>}
      {!canOpen && (
        <Note>To send this by SMS, open Ninaivootal on your phone.</Note>
      )}

      <WishText
        label="Your wish"
        rows={4}
        value={text}
        onChange={change}
        problem={isEmpty ? "Please write your wish." : ""}
      />
      <CopyRow text={text} disabled={isEmpty} />

      {canOpen && (
        <div style={{ marginTop: "16px" }}>
          <Button
            kind="main"
            style={wide}
            {...(isEmpty ? { disabled: true } : link)}
          >
            Open {isSms ? "Messages" : "WhatsApp"}
            <ExternalLink size={18} aria-hidden="true" />
          </Button>
          <p
            className="user-text"
            style={{ ...formNote, fontSize: "14px", marginTop: "8px" }}
          >
            {wish.phone
              ? `Opens ${label}’s chat, the number ending ${wish.phone.slice(-4)}, with your wish typed. You press Send there.`
              : "Choose a person or a group in WhatsApp. Your wish is already typed. You press Send there."}
          </p>
        </div>
      )}

      <div
        style={{
          marginTop: "20px",
          paddingTop: "16px",
          borderTop: `1px solid ${COLORS.border}`,
        }}
      >
        {sent ? (
          <p style={{ fontSize: "15px" }}>You marked this as sent.</p>
        ) : (
          <>
            <p style={{ fontSize: "15px", marginBottom: "8px" }}>
              Did you send it?
            </p>
            <Button
              onClick={pressSent}
              disabled={saving}
              style={{ ...wide, fontSize: "15px", color: COLORS.primaryText }}
            >
              <Check size={18} aria-hidden="true" />
              {saving ? "Saving…" : "Yes, I’ve sent it"}
            </Button>
            <p style={formNote}>
              This only marks it as done. Nothing is sent.
            </p>
            {saveFailed && (
              <p role="alert" style={{ ...formProblem, fontSize: "14px" }}>
                Could not save. Please check your connection and try again.
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}

function CopyRow({ text, disabled }) {
  const [result, setResult] = useState(""); // "copied" or "failed"

  useEffect(() => {
    if (result !== "copied") return;
    const timer = setTimeout(() => setResult(""), COPIED_MS);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    setResult("");
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  }

  return (
    <>
      <div className="wish-copy">
        <p style={{ ...formNote, fontSize: "14px", marginTop: 0 }}>
          Changes here are only for this time.
        </p>
        <Button
          onClick={copy}
          disabled={disabled}
          style={{ color: COLORS.primaryText }}
        >
          <Copy size={18} aria-hidden="true" />
          <span aria-live="polite">
            {result === "copied" ? "Copied" : "Copy wish"}
          </span>
        </Button>
      </div>
      {result === "failed" && (
        <p role="alert" style={{ ...formProblem, fontSize: "14px" }}>
          Could not copy. Please select the wish and copy it yourself.
        </p>
      )}
    </>
  );
}
