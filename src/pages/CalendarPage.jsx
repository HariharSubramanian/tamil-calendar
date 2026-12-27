// src/pages/CalendarPage.jsx
// Reminders-only calendar. Phones show dots on the dates and the next reminder.
// Laptops show names on the dates, with the chosen day and the next three
// reminders beside the month. Both are the same page: see src/index.css.
import { useState, useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { getTamilMonthNames } from "../utils/tamilDate";
import { listReminders } from "../firebase/reminders";
import { refreshOccurrences } from "../firebase/refreshOccurrences";
import { useToday } from "../hooks/useToday";
import {
  daysInMonth,
  daysUntil,
  nextReminderDate,
  parseIso,
  remindersForMonth,
  yearsAt,
} from "../utils/reminderDates";
import Button from "../components/Button";
import LoadingScreen from "../components/LoadingScreen";
import Page from "../components/Page";
import { COLORS, REMINDER, SELECTED } from "../theme/colors";

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const NAMES_PER_DAY = 2; // on a laptop, then "+1 more"
const COMING_UP = 3; // on a laptop; phones show only the first

// "Friday, 29 January 2027, 2 reminders", read out for a date.
function describeDay(date, count) {
  const full = date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  if (!count) return full;
  return `${full}, ${count} ${count === 1 ? "reminder" : "reminders"}`;
}

export default function CalendarPage() {
  const { user } = useAuth();
  const location = useLocation();
  const today = useToday();

  const focusIso = location.state?.focusDate || null;
  const focusDate = focusIso ? parseIso(focusIso) : null;

  const [view, setView] = useState(
    focusDate
      ? new Date(focusDate.getFullYear(), focusDate.getMonth(), 1)
      : new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [sel, setSel] = useState(
    focusDate ? focusDate.getDate() : today.getDate(),
  );
  const [shownToday, setShownToday] = useState(today);
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  function load() {
    if (!user) return;
    setLoading(true);
    setError(false);
    listReminders(user.uid)
      .then((data) => {
        setReminders(data);
        setLoading(false);
        // Not awaited: the calendar is already on screen by now.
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

  const y = view.getFullYear();
  const m = view.getMonth();
  const first = new Date(y, m, 1).getDay();
  const days = daysInMonth(y, m + 1);
  const label = view.toLocaleString("default", { month: "long" });
  const taMonths = getTamilMonthNames(y, m);

  const rmap = useMemo(
    () => remindersForMonth(reminders, y, m),
    [reminders, y, m],
  );

  // The next reminders, soonest first.
  const comingUp = useMemo(
    () =>
      reminders
        .map((r) => ({ r, next: nextReminderDate(r, today) }))
        .filter(({ next }) => next)
        .map(({ r, next }) => ({ r, next, days: daysUntil(next, today) }))
        .sort((a, b) => a.days - b.days)
        .slice(0, COMING_UP),
    [reminders, today],
  );

  const selRems = sel ? rmap[sel] || [] : [];
  const isThisMonth = m === today.getMonth() && y === today.getFullYear();
  const onTodayExactly = isThisMonth && sel === today.getDate();
  const showToday = !isThisMonth || (sel !== null && !onTodayExactly);

  function goToday() {
    setView(new Date(today.getFullYear(), today.getMonth(), 1));
    setSel(today.getDate());
  }

  // The day has changed while the calendar was open. Move to the new day, unless
  // the user had picked another date or month.
  if (shownToday !== today) {
    setShownToday(today);
    const todayWasSelected =
      y === shownToday.getFullYear() &&
      m === shownToday.getMonth() &&
      sel === shownToday.getDate();
    if (todayWasSelected) goToday();
  }

  // Moving from a 31-day month to a shorter one keeps the selected day real.
  function changeMonth(step) {
    const target = new Date(y, m + step, 1);
    const lastDay = daysInMonth(target.getFullYear(), target.getMonth() + 1);
    setView(target);
    setSel((day) => (day ? Math.min(day, lastDay) : day));
  }

  // " (turning 62)" or " (37 years)", or nothing when there is no age to show.
  function yearsText(r) {
    const years = yearsAt(r, y);
    if (years == null) return "";
    return r.occasion === "anniversary"
      ? ` (${years} ${years === 1 ? "year" : "years"})`
      : ` (turning ${years})`;
  }

  if (loading) return <LoadingScreen message="Loading your calendar…" />;
  if (error) return <LoadingScreen onRetry={load} timeoutMs={0} />;

  // In the top row on phones, and beside the month on laptops.
  const todayButton = showToday && (
    <Button
      kind="main"
      onClick={goToday}
      style={{
        padding: "4px 10px",
        fontSize: "13px",
        borderRadius: "22px",
        whiteSpace: "nowrap",
      }}
    >
      ↩ Today
    </Button>
  );

  return (
    <Page wide>
      <div className="only-phone" style={{ marginBottom: "12px" }}>
        <div className="page-top">
          <h2 className="page-title">Calendar</h2>
          {todayButton}
          <Button kind="main" to="/reminders/add">
            + Add
          </Button>
        </div>
      </div>

      <div className="calendar">
        {comingUp.length > 0 && (
          <section className="coming-up">
            <h2
              className="coming-up-title"
              style={{ fontSize: "16px", fontWeight: 600, marginBottom: "8px" }}
            >
              Coming up
            </h2>
            <ul>
              {comingUp.map(({ r, next, days }) => (
                <li
                  key={r.id}
                  className="user-text"
                  style={{
                    background: REMINDER.bg,
                    border: `1px solid ${REMINDER.dot}33`,
                    borderRadius: "10px",
                    padding: "10px 14px",
                    marginBottom: "12px",
                  }}
                >
                  <p>
                    <span style={{ color: REMINDER.text, fontWeight: 600 }}>
                      {r.label}
                    </span>
                    <span style={{ color: COLORS.textMuted, fontSize: "14px" }}>
                      {" — "}
                      {days === 0
                        ? "today!"
                        : `in ${days} day${days === 1 ? "" : "s"}`}
                    </span>
                  </p>
                  <p
                    className="coming-up-date"
                    style={{ color: COLORS.textMuted, fontSize: "13px" }}
                  >
                    {describeDay(parseIso(next))}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="calendar-month">
          {/* The outer columns are equal, so the month stays in the middle. */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto 1fr",
              alignItems: "center",
            }}
          >
            <button
              title="Previous month"
              onClick={() => changeMonth(-1)}
              style={{ ...arrow, justifySelf: "start" }}
            >
              ‹
            </button>
            <h2
              className="month-title"
              style={{ fontWeight: 600, textAlign: "center" }}
            >
              {label} {y}
            </h2>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                alignItems: "center",
              }}
            >
              <div className="only-laptop">{todayButton}</div>
              <button
                title="Next month"
                onClick={() => changeMonth(1)}
                style={arrow}
              >
                ›
              </button>
            </div>
          </div>
          <div
            style={{
              fontSize: "15px",
              color: COLORS.textMuted,
              textAlign: "center",
            }}
          >
            {taMonths} மாதம்
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7,minmax(0,1fr))",
              gap: "2px",
              marginTop: "12px",
              "--day-line": COLORS.border,
            }}
          >
            {WD.map((d) => (
              <div
                key={d}
                style={{
                  textAlign: "center",
                  fontSize: "13px",
                  color: COLORS.textMuted,
                  padding: "4px 0",
                  fontWeight: 500,
                }}
              >
                {d}
              </div>
            ))}
            {Array(first)
              .fill(null)
              .map((_, i) => (
                <div key={"e" + i} />
              ))}
            {Array.from({ length: days }, (_, i) => i + 1).map((day) => (
              <Day
                key={day}
                day={day}
                fullName={describeDay(new Date(y, m, day), rmap[day]?.length)}
                reminders={rmap[day] || []}
                isToday={day === today.getDate() && isThisMonth}
                isSelected={day === sel}
                onClick={() => setSel(day === sel ? null : day)}
              />
            ))}
          </div>
        </section>

        {/* Always here, so that a screen reader reads out the day when it changes. */}
        <section className="calendar-day" aria-live="polite">
          {sel && (
            <div
              style={{
                margin: "14px 0 20px",
                borderRadius: "12px",
                border: `1px solid ${COLORS.primary}44`,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  background: SELECTED,
                  color: COLORS.white,
                  padding: "10px 14px",
                  fontSize: "15px",
                  fontWeight: 500,
                }}
              >
                {label} {sel}, {y}
              </div>
              <div
                className="user-text"
                style={{ background: "#f4f8fc", padding: "12px 14px" }}
              >
                {selRems.length === 0 ? (
                  <p style={{ color: COLORS.textMuted, fontSize: "14px" }}>
                    No reminders on this day.
                  </p>
                ) : (
                  selRems.map((r) => (
                    <div key={r.id} style={{ marginBottom: "12px" }}>
                      <div style={{ fontWeight: 600, fontSize: "15px" }}>
                        {r.label}
                      </div>
                      <div
                        style={{
                          fontSize: "14px",
                          color: REMINDER.text,
                          marginTop: "2px",
                        }}
                      >
                        {r.type === "tamil"
                          ? "Star Birthday"
                          : r.occasion === "anniversary"
                            ? "Anniversary"
                            : "Birthday"}
                        {yearsText(r)}
                      </div>
                      {r.alertMessage && (
                        <div
                          style={{
                            fontSize: "14px",
                            color: COLORS.textMuted,
                            marginTop: "3px",
                          }}
                        >
                          {r.alertMessage}
                        </div>
                      )}
                      <span
                        style={{
                          display: "inline-block",
                          marginTop: "6px",
                          fontSize: "12px",
                          padding: "2px 8px",
                          borderRadius: "20px",
                          fontWeight: 500,
                          background: REMINDER.bg,
                          color: REMINDER.text,
                        }}
                      >
                        Reminder
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      <div
        className="user-text"
        style={{
          marginTop: "20px",
          paddingTop: "12px",
          borderTop: `1px solid ${COLORS.border}`,
          textAlign: "center",
          fontSize: "13px",
          color: COLORS.textMuted,
        }}
      >
        {user?.email}
      </div>
    </Page>
  );
}

const arrow = {
  width: "40px",
  height: "44px",
  fontSize: "32px",
  lineHeight: 1,
  color: COLORS.primary,
  cursor: "pointer",
};

// One date. Phones show the dots and laptops the names.
function Day({ day, fullName, reminders, isToday, isSelected, onClick }) {
  const textColor = isSelected ? COLORS.white : REMINDER.text;
  const more = reminders.length - NAMES_PER_DAY;
  return (
    <button
      type="button"
      className="day"
      aria-label={fullName}
      aria-pressed={isSelected}
      aria-current={isToday ? "date" : undefined}
      onClick={onClick}
      style={{
        background: isSelected
          ? SELECTED
          : reminders.length > 0
            ? REMINDER.bg
            : "transparent",
        ...(isToday && { border: `2px solid ${SELECTED}` }),
      }}
    >
      <span
        style={{
          fontWeight: isToday ? 600 : 400,
          color: isSelected ? COLORS.white : isToday ? SELECTED : "inherit",
        }}
      >
        {day}
      </span>
      {reminders.length > 0 && (
        <>
          <span className="day-dots">
            {reminders.slice(0, 3).map((r) => (
              <span
                key={r.id}
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "50%",
                  background: isSelected ? COLORS.white : REMINDER.dot,
                }}
              />
            ))}
          </span>
          <span className="day-names" style={{ color: textColor }}>
            {reminders.slice(0, NAMES_PER_DAY).map((r) => (
              <span key={r.id} className="day-name">
                {r.label}
              </span>
            ))}
            {more > 0 && <strong>+{more} more</strong>}
          </span>
        </>
      )}
    </button>
  );
}
