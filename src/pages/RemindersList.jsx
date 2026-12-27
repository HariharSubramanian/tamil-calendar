// ===========================================================================
// src/pages/RemindersList.jsx
// All reminders by next date: "Upcoming this year", then "Next year or later".
// Logo-derived blue/navy palette via theme/colors.
// ===========================================================================

import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Pencil, Trash2, Settings as SettingsIcon } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { MONTH_TAMIL_TO_SCRIPT } from "../data/tamilMonths";
import { NAK_TAMIL_TO_SCRIPT } from "../data/nakshatras";
import { listReminders, deleteReminder } from "../firebase/reminders";
import { refreshOccurrences } from "../firebase/refreshOccurrences";
import { useToday } from "../hooks/useToday";
import {
  daysUntil,
  nextReminderDate,
  parseIso,
  yearsAt,
} from "../utils/reminderDates";
import SignOutButton from "../components/SignOutButton";
import LoadingScreen from "../components/LoadingScreen";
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
    return r.occasion === "anniversary" ? "Anniversary" : "Date of Birth";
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
  function goToCalendar(next) {
    navigate("/calendar", next ? { state: { focusDate: next } } : undefined);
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
      setConfirmId(null);
      load();
    } catch (e) {
      console.error(e);
      setDeleteFailed(true);
    } finally {
      setDeleting(false);
    }
  }

  const iconBtn = {
    border: `1px solid ${COLORS.borderSoft}`,
    borderRadius: "8px",
    background: "none",
    padding: "6px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  };

  const card = ({ r, next, days }, faded) => (
    <div
      key={r.id}
      style={{
        border: `1px solid ${COLORS.borderSoft}`,
        borderRadius: "10px",
        padding: "12px",
        marginBottom: "8px",
        opacity: faded ? 0.7 : 1,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
        }}
      >
        <div
          style={{ cursor: "pointer", flex: 1 }}
          onClick={() => goToCalendar(next)}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontWeight: 500, fontSize: "14px" }}>{r.label}</span>
            {days != null && (
              <span
                style={{
                  fontSize: "10.5px",
                  fontWeight: 500,
                  color: REMINDER.text,
                  background: REMINDER.bg,
                  borderRadius: "20px",
                  padding: "1px 8px",
                }}
              >
                {countdown(days)}
              </span>
            )}
            {r.emailMe === false && (
              <span
                style={{
                  fontSize: "10.5px",
                  fontWeight: 500,
                  color: COLORS.navy,
                  background: COLORS.navyBg,
                  borderRadius: "20px",
                  padding: "1px 8px",
                }}
              >
                Email off
              </span>
            )}
          </div>
          <div
            style={{ fontSize: "13px", color: COLORS.navy, marginTop: "2px" }}
          >
            {typeLabel(r)}
          </div>
          <div style={{ fontSize: "12px", color: "#666", marginTop: "3px" }}>
            {next ? (
              <>
                {describeDate(next)}
                {yearsSuffix(r, next)}
              </>
            ) : (
              <span style={{ color: COLORS.danger }}>
                This date doesn’t exist. Tap the pencil to correct it.
              </span>
            )}
          </div>
        </div>
        <div style={{ display: "flex", gap: "6px", marginLeft: "8px" }}>
          <button
            style={iconBtn}
            title="Edit"
            onClick={() => navigate(`/reminders/add?edit=${r.id}`)}
          >
            <Pencil size={16} color={COLORS.primary} />
          </button>
          <button
            style={iconBtn}
            title="Delete"
            onClick={() => askToDelete(r.id)}
          >
            <Trash2 size={16} color={COLORS.danger} />
          </button>
        </div>
      </div>
      {confirmId === r.id && (
        <div
          style={{
            marginTop: "10px",
            padding: "10px",
            background: COLORS.dangerBg,
            border: "1px solid #f3c0c0",
            borderRadius: "8px",
          }}
        >
          <div style={{ fontSize: "13px", color: "#a33", marginBottom: "8px" }}>
            Delete “{r.label}”? This can’t be undone.
          </div>
          {deleteFailed && (
            <div
              role="alert"
              style={{
                fontSize: "13px",
                fontWeight: 600,
                color: "#a33",
                marginBottom: "8px",
              }}
            >
              Could not delete. Please check your connection and try again.
            </div>
          )}
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              onClick={() => doDelete(r.id)}
              disabled={deleting}
              style={{
                fontSize: "12px",
                background: COLORS.danger,
                color: "#fff",
                border: "none",
                borderRadius: "6px",
                padding: "6px 12px",
                cursor: deleting ? "default" : "pointer",
                opacity: deleting ? 0.6 : 1,
              }}
            >
              {deleting ? "Deleting…" : "Delete"}
            </button>
            <button
              onClick={() => setConfirmId(null)}
              disabled={deleting}
              style={{
                fontSize: "12px",
                background: "none",
                color: "#666",
                border: "1px solid #ddd",
                borderRadius: "6px",
                padding: "6px 12px",
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );

  if (loading) return <LoadingScreen message="Loading your reminders…" />;
  if (error) return <LoadingScreen onRetry={load} timeoutMs={0} />;

  return (
    <div
      style={{
        maxWidth: "480px",
        margin: "0 auto",
        padding: "16px",
        fontFamily: "Noto Sans Tamil, system-ui, sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "12px",
        }}
      >
        <button
          onClick={() => navigate("/calendar")}
          style={{
            fontSize: "14px",
            border: "1px solid #ddd",
            borderRadius: "8px",
            padding: "6px 12px",
            cursor: "pointer",
            background: "none",
          }}
        >
          ✕ Close
        </button>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <button
            onClick={() => navigate("/settings")}
            title="Settings"
            style={iconBtn}
          >
            <SettingsIcon size={16} color={COLORS.navy} />
          </button>
          <SignOutButton />
        </div>
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "12px",
        }}
      >
        <h2 style={{ fontSize: "18px", fontWeight: 500, margin: 0 }}>
          All Reminders
        </h2>
        <button
          onClick={() => navigate("/reminders/add")}
          style={{
            fontSize: "13px",
            background: COLORS.primary,
            color: "#fff",
            border: "none",
            borderRadius: "8px",
            padding: "8px 14px",
            cursor: "pointer",
            fontWeight: 500,
          }}
        >
          + Add
        </button>
      </div>

      {list.length === 0 ? (
        <p style={{ fontSize: "13px", color: "#999" }}>
          No reminders yet. Tap “+ Add” to create one.
        </p>
      ) : (
        <>
          <h3
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: COLORS.primary,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
              margin: "4px 0 8px",
            }}
          >
            Upcoming this year
          </h3>
          {thisYear.length === 0 ? (
            <p
              style={{
                fontSize: "12.5px",
                color: "#999",
                marginBottom: "16px",
              }}
            >
              Nothing more this year.
            </p>
          ) : (
            thisYear.map((item) => card(item, false))
          )}

          {later.length > 0 && (
            <>
              <h3
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#999",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  margin: "20px 0 8px",
                }}
              >
                Next year or later
              </h3>
              {later.map((item) => card(item, true))}
            </>
          )}
        </>
      )}
    </div>
  );
}
