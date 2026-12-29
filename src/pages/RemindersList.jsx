// ===========================================================================
// src/pages/RemindersList.jsx
// All reminders by next date: "Upcoming this year", then "Next year or later".
// Logo-derived blue/navy palette via theme/colors.
// ===========================================================================

import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Pencil, Trash2 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { MONTH_TAMIL_TO_SCRIPT } from "../data/tamilMonths";
import { NAK_TAMIL_TO_SCRIPT } from "../data/nakshatras";
import {
  deleteReminder,
  listReminders,
  updateReminder,
} from "../firebase/reminders";
import { refreshOccurrences } from "../firebase/refreshOccurrences";
import { useToday } from "../hooks/useToday";
import {
  daysUntil,
  nextReminderDate,
  parseIso,
  yearsAt,
} from "../utils/reminderDates";
import { wishesDue } from "../utils/wishDates";
import { forgetDraft } from "../utils/wishDraft";
import Button from "../components/Button";
import LoadingScreen from "../components/LoadingScreen";
import Page from "../components/Page";
import WishBox from "../components/WishBox";
import { COLORS, REMINDER } from "../theme/colors";

export default function RemindersList() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const today = useToday();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);

  function load() {
    if (!user) return;
    setLoading(true);
    setError(false);
    listReminders(user.uid)
      .then((data) => {
        setList(data);
        setLoading(false);
        // Not awaited: the list is already on screen by now.
        refreshOccurrences(user.uid, data);
      })
      .catch((e) => {
        console.error(e);
        setError(true);
        setLoading(false);
      });
  }

  useEffect(() => {
    load();
  }, [user]);

  // Each reminder with its next date, soonest first. Everything on a card (the
  // date, the age and the countdown) is about that same next date.
  const { thisYear, later } = useMemo(() => {
    const items = list.map((r) => {
      const next = nextReminderDate(r, today);
      return { r, next, days: next ? daysUntil(next, today) : null };
    });
    // Reminders with no real date (e.g. an old "31 April") go last.
    items.sort((a, b) => (a.days ?? Infinity) - (b.days ?? Infinity));

    const isThisYear = ({ next }) =>
      next !== null && parseIso(next).getFullYear() === today.getFullYear();
    return {
      thisYear: items.filter(isThisYear),
      later: items.filter((item) => !isThisYear(item)),
    };
  }, [list, today]);
  const wishes = useMemo(() => wishesDue(list, today), [list, today]);

  function describeDate(next) {
    const date = parseIso(next);
    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      // Only shown when it isn't this year.
      year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
    });
  }
  function typeLabel(r) {
    if (r.type === "tamil") {
      return `${MONTH_TAMIL_TO_SCRIPT[r.tamilMonth] || r.tamilMonth} · ${NAK_TAMIL_TO_SCRIPT[r.tamilStar] || r.tamilStar}`;
    }
    return r.occasion === "anniversary" ? "Anniversary" : "Birthday";
  }
  function ordinal(n) {
    const s = ["th", "st", "nd", "rd"];
    const v = n % 100;
    return s[(v - 20) % 10] || s[v] || s[0];
  }
  function yearsSuffix(r, next) {
    const n = yearsAt(r, parseIso(next).getFullYear());
    if (n == null) return "";
    return r.occasion === "anniversary"
      ? ` · ${n}${ordinal(n)} anniversary`
      : ` · turning ${n}`;
  }
  function countdown(days) {
    if (days == null) return "";
    if (days === 0) return "Today";
    if (days === 1) return "Tomorrow";
    return `in ${days} days`;
  }
  function askToDelete(id) {
    if (deleting) return; // its result must show under its own reminder
    setDeleteFailed(false);
    setConfirmId(id);
  }
  async function doDelete(id) {
    setDeleteFailed(false);
    setDeleting(true);
    try {
      await deleteReminder(user.uid, id);
      forgetDraft(id);
      setConfirmId(null);
      load();
    } catch (e) {
      console.error(e);
      setDeleteFailed(true);
    } finally {
      setDeleting(false);
    }
  }

  // A wish that was marked as sent by mistake.
  async function markNotSent(id) {
    const changes = { wishDoneFor: null };
    await updateReminder(user.uid, id, changes);
    setList((all) => all.map((r) => (r.id === id ? { ...r, ...changes } : r)));
  }

  const tag = (text, color, background) => (
    <span
      style={{
        fontSize: "12px",
        fontWeight: 500,
        color,
        background,
        borderRadius: "20px",
        padding: "2px 8px",
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </span>
  );

  const card = ({ r, next, days }) => (
    <li
      key={r.id}
      className="user-text"
      style={{
        background: COLORS.card,
        border: `1px solid ${COLORS.border}`,
        borderRadius: "10px",
        padding: "12px",
      }}
    >
      <div className="card-row">
        {/* Opens its date on the calendar. */}
        <Link
          to="/calendar"
          state={next ? { focusDate: next } : undefined}
          className="card-text"
        >
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              flexWrap: "wrap",
            }}
          >
            <span
              className="user-text"
              style={{ fontWeight: 600, fontSize: "15px" }}
            >
              {r.label}
            </span>
            {days != null && tag(countdown(days), REMINDER.text, REMINDER.bg)}
            {r.emailMe === false &&
              tag("Email off", COLORS.heading, COLORS.navyTint)}
          </span>
          <span
            style={{
              display: "block",
              fontSize: "14px",
              color: COLORS.heading,
              marginTop: "2px",
            }}
          >
            {typeLabel(r)}
          </span>
          <span
            style={{
              display: "block",
              fontSize: "13px",
              color: next ? COLORS.textMuted : COLORS.dangerText,
              marginTop: "3px",
            }}
          >
            {next
              ? `${describeDate(next)}${yearsSuffix(r, next)}`
              : "This date doesn’t exist. Tap the pencil to correct it."}
          </span>
        </Link>
        <Button
          className="button card-button"
          aria-label={`Edit ${r.label}`}
          onClick={() => navigate(`/reminders/add?edit=${r.id}`)}
          style={{ color: COLORS.primaryText }}
        >
          <Pencil size={18} aria-hidden="true" />
          <span className="card-button-word">Edit</span>
        </Button>
        <Button
          className="button card-button"
          aria-label={`Delete ${r.label}`}
          onClick={() => askToDelete(r.id)}
          style={{ color: COLORS.dangerText }}
        >
          <Trash2 size={18} aria-hidden="true" />
          <span className="card-button-word">Delete</span>
        </Button>
      </div>
      {confirmId === r.id && (
        <div
          style={{
            marginTop: "10px",
            padding: "10px",
            background: COLORS.dangerPanel,
            border: `1px solid ${COLORS.dangerPanelBorder}`,
            borderRadius: "8px",
          }}
        >
          <div
            style={{
              fontSize: "14px",
              color: COLORS.dangerPanelText,
              marginBottom: "8px",
            }}
          >
            Delete “{r.label}”? This can’t be undone.
          </div>
          {deleteFailed && (
            <div
              role="alert"
              style={{
                fontSize: "14px",
                fontWeight: 600,
                color: COLORS.dangerPanelText,
                marginBottom: "8px",
              }}
            >
              Could not delete. Please check your connection and try again.
            </div>
          )}
          <div style={{ display: "flex", gap: "8px" }}>
            <Button
              kind="dangerFilled"
              onClick={() => doDelete(r.id)}
              disabled={deleting}
            >
              {deleting ? "Deleting…" : "Delete"}
            </Button>
            <Button onClick={() => setConfirmId(null)} disabled={deleting}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </li>
  );

  if (loading) return <LoadingScreen message="Loading your reminders…" />;
  if (error) return <LoadingScreen onRetry={load} timeoutMs={0} />;

  const heading = {
    fontSize: "13px",
    fontWeight: 600,
    color: COLORS.primaryText,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
    margin: "20px 0 8px",
  };

  return (
    <Page wide>
      <div className="page-top">
        <h2 className="page-title">Reminders</h2>
        <div className="only-phone">
          <Button kind="main" to="/reminders/add">
            + Add
          </Button>
        </div>
      </div>

      <WishBox wishes={wishes} onNotSent={markNotSent} />

      {list.length === 0 ? (
        <p
          style={{
            fontSize: "14px",
            color: COLORS.textMuted,
            marginTop: "12px",
          }}
        >
          No reminders yet. Tap “+ Add” to create one.
        </p>
      ) : (
        <>
          <h3 style={heading}>Upcoming this year</h3>
          {thisYear.length === 0 ? (
            <p style={{ fontSize: "14px", color: COLORS.textMuted }}>
              Nothing more this year.
            </p>
          ) : (
            <ul className="cards">{thisYear.map(card)}</ul>
          )}

          {later.length > 0 && (
            <>
              <h3 style={heading}>Next year or later</h3>
              <ul className="cards">{later.map(card)}</ul>
            </>
          )}
        </>
      )}
    </Page>
  );
}
