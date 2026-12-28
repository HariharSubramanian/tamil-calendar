// src/pages/CalendarPage.jsx
// Reminders-only calendar. Phones show dots on the dates and the next reminder.
// Laptops show names and Tamil dates on the dates, with the chosen day and the
// next three reminders beside the month. Both are the same page: src/index.css
// decides the look. Only "Coming up" has different contents (useIsLaptop). Wishes that
// wait to be sent are at the top, and "Coming up" leaves them out.
import {
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { MONTH_TAMIL_TO_SCRIPT } from "../data/tamilMonths";
import { fullDate } from "../utils/fullDate";
import { tamilDateOf } from "../utils/starDate";
import { getTamilMonthNames } from "../utils/tamilDate";
import { describeTamilDay } from "../utils/tamilDay";
import { listReminders } from "../firebase/reminders";
import { refreshOccurrences } from "../firebase/refreshOccurrences";
import { useIsLaptop } from "../hooks/useIsLaptop";
import { useMonthEffect } from "../hooks/useMonthEffect";
import { useSwipe } from "../hooks/useSwipe";
import { useToday } from "../hooks/useToday";
import {
  daysInMonth,
  daysUntil,
  nextReminderDate,
  parseIso,
  remindersForMonth,
  toIso,
  yearsAt,
} from "../utils/reminderDates";
import { wishesDue } from "../utils/wishDates";
import Button from "../components/Button";
import LoadingScreen from "../components/LoadingScreen";
import Page from "../components/Page";
import TodayButton from "../components/TodayButton";
import WishBox from "../components/WishBox";
import { COLORS, REMINDER, SELECTED } from "../theme/colors";

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const COMING_UP = 3; // on a laptop; phones show only the first

// "Friday, 29 January 2027, 2 reminders", read out for a date.
function describeDay(date, count) {
  if (!count) return fullDate(date);
  return `${fullDate(date)}, ${count} ${count === 1 ? "reminder" : "reminders"}`;
}

export default function CalendarPage() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const today = useToday();
  const isLaptop = useIsLaptop();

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
  const [shownKey, setShownKey] = useState(location.key);
  const [openedFromList, setOpenedFromList] = useState(0);
  const [todayPresses, setTodayPresses] = useState(0);
  const dayPanel = useRef(null);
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

  const selIso = sel ? toIso(new Date(y, m, sel)) : null;

  // The wishes that wait to be sent. Sent ones are only on the Reminders page.
  const wishes = useMemo(
    () => wishesDue(reminders, today).filter(({ sent }) => !sent),
    [reminders, today],
  );

  // The next reminders, soonest first.
  const comingUp = useMemo(
    () =>
      reminders
        .map((r) => ({ r, next: nextReminderDate(r, today) }))
        .filter(({ next }) => next)
        .map(({ r, next }) => ({ r, next, days: daysUntil(next, today) }))
        .sort((a, b) => a.days - b.days),
    [reminders, today],
  );
  // A laptop leaves out what the wishes and the chosen day, just above, already show.
  // A phone has room for only one of the two: the wishes, or the next reminder.
  const inWishes = ({ r }) => wishes.some((wish) => wish.r.id === r.id);
  const shownComingUp = isLaptop
    ? comingUp
        .filter((item) => item.next !== selIso && !inWishes(item))
        .slice(0, COMING_UP)
    : comingUp.slice(0, wishes.length > 0 ? 0 : 1);

  const selRems = sel ? rmap[sel] || [] : [];
  const isThisMonth = m === today.getMonth() && y === today.getFullYear();
  const onTodayExactly = isThisMonth && sel === today.getDate();
  const showToday = !isThisMonth || (sel !== null && !onTodayExactly);

  function goTo(date) {
    setView(new Date(date.getFullYear(), date.getMonth(), 1));
    setSel(date.getDate());
  }
  const goToday = () => goTo(today);

  // The browser's Back can lead from one date of the calendar to another.
  if (shownKey !== location.key) {
    setShownKey(location.key);
    if (focusDate) goTo(focusDate);
  }

  // After the new day is on the page, so that a screen reader reads that one.
  useEffect(() => {
    if (openedFromList > 0) dayPanel.current?.focus();
  }, [openedFromList]);

  function openFromList(iso) {
    goTo(parseIso(iso));
    setOpenedFromList((count) => count + 1);
  }

  // Opens the form, which comes back to this date (see AddReminder.jsx). The date
  // is also kept in this page's own history entry, for the browser's Back.
  function openForm(url) {
    navigate("/calendar", { replace: true, state: { focusDate: selIso } });
    navigate(url, { state: { calendarDate: selIso } });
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

  const { sheets, prepare } = useMonthEffect(view, today, sel);

  // The Today button. Not for a new day that starts by itself: that has no effect.
  function pressToday() {
    prepare((today.getFullYear() - y) * 12 + today.getMonth() - m, true);
    goToday();
    setTodayPresses((count) => count + 1);
  }

  // The button is gone after it is pressed, so the focus moves to today's date. The
  // first sheet is the real one; the copy of the old dates comes after it.
  useLayoutEffect(() => {
    if (todayPresses === 0) return;
    sheets.current?.firstElementChild
      .querySelector(".day-today")
      ?.focus({ preventScroll: true });
  }, [todayPresses, sheets]);

  // By swiping or with the arrows. Moving from a 31-day month to a shorter one keeps
  // the selected day real.
  function changeMonth(step) {
    prepare(step);
    const target = new Date(y, m + step, 1);
    const lastDay = daysInMonth(target.getFullYear(), target.getMonth() + 1);
    setView(target);
    setSel((day) => (day ? Math.min(day, lastDay) : day));
  }

  const swipe = useSwipe(changeMonth);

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
    <TodayButton number={today.getDate()} onClick={pressToday} />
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
        <WishBox wishes={wishes} />
        {isLaptop
          ? reminders.length > 0 && (
              <section className="coming-up">
                <h2
                  style={{
                    fontSize: "16px",
                    fontWeight: 600,
                    marginBottom: "8px",
                  }}
                >
                  Coming up
                </h2>
                {shownComingUp.length === 0 && (
                  <p style={{ color: COLORS.textMuted, fontSize: "14px" }}>
                    No other reminders coming up.
                  </p>
                )}
                <ul>
                  {shownComingUp.map((item) => (
                    <li key={item.r.id}>
                      <button
                        type="button"
                        className="coming-up-item user-text"
                        onClick={() => openFromList(item.next)}
                        style={comingUpBox}
                      >
                        <ComingUpText {...item} />
                        <span
                          style={{
                            display: "block",
                            color: COLORS.textMuted,
                            fontSize: "13px",
                          }}
                        >
                          {fullDate(parseIso(item.next))}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )
          : shownComingUp.length > 0 && (
              <section className="coming-up">
                <ul>
                  {shownComingUp.map((item) => (
                    <li
                      key={item.r.id}
                      className="user-text"
                      style={comingUpBox}
                    >
                      <ComingUpText {...item} />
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

          <div {...swipe} className="month-grid">
            <div className="month-row">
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
            </div>
            {/* useMonthEffect puts a copy of the dates in here for a moment. */}
            <div ref={sheets} className="month-sheets">
              <div className="month-dates">
                {Array(first)
                  .fill(null)
                  .map((_, i) => (
                    <div key={"e" + i} />
                  ))}
                {Array.from({ length: days }, (_, i) => i + 1).map((day) => {
                  const date = new Date(y, m, day);
                  return (
                    <Day
                      key={day}
                      day={day}
                      tamil={tamilDateOf(toIso(date))}
                      fullName={describeDay(date, rmap[day]?.length)}
                      reminders={rmap[day] || []}
                      isToday={day === today.getDate() && isThisMonth}
                      isSelected={day === sel}
                      onClick={() => setSel(day === sel ? null : day)}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Always here, so that a screen reader reads out the day when it changes. */}
        <section
          ref={dayPanel}
          className="calendar-day"
          aria-live="polite"
          aria-label="Chosen day"
          tabIndex={-1}
        >
          {sel && (
            <div
              style={{
                margin: "14px 0 20px",
                borderRadius: "12px",
                border: `1px solid ${SELECTED.line}`,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  background: SELECTED.bg,
                  color: SELECTED.text,
                  padding: "10px 14px",
                  fontSize: "15px",
                  fontWeight: 500,
                }}
              >
                {fullDate(parseIso(selIso))}
                <div style={{ fontSize: "14px", fontWeight: 400 }}>
                  {describeTamilDay(selIso)}
                </div>
              </div>
              <div
                className="user-text"
                style={{ background: COLORS.panel, padding: "12px 14px" }}
              >
                {selRems.length === 0 ? (
                  <p style={{ color: COLORS.textMuted, fontSize: "14px" }}>
                    No reminders on this day.
                  </p>
                ) : (
                  selRems.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "8px",
                        marginBottom: "12px",
                      }}
                    >
                      <div className="user-text" style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: "15px" }}>
                          {r.label}
                        </div>
                        <div
                          style={{
                            fontSize: "14px",
                            color: REMINDER.textOnPanel,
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
                      </div>
                      <Button
                        aria-label={`Edit ${r.label}`}
                        onClick={() => openForm(`/reminders/add?edit=${r.id}`)}
                        style={{ flex: "none", color: COLORS.primaryText }}
                      >
                        Edit
                      </Button>
                    </div>
                  ))
                )}
                <Button
                  onClick={() => openForm("/reminders/add")}
                  style={{
                    width: "100%",
                    marginTop: selRems.length === 0 ? "12px" : 0,
                    color: COLORS.primaryText,
                  }}
                >
                  Add a reminder for this date
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}

const arrow = {
  width: "40px",
  height: "44px",
  fontSize: "32px",
  lineHeight: 1,
  color: COLORS.primaryText,
  cursor: "pointer",
};

const comingUpBox = {
  background: REMINDER.bg,
  border: `1px solid ${REMINDER.line}`,
  borderRadius: "10px",
  padding: "10px 14px",
  marginBottom: "12px",
};

// "Amma — in 4 days"
function ComingUpText({ r, days }) {
  const when =
    days === 0 ? "today!" : days === 1 ? "tomorrow" : `in ${days} days`;
  return (
    <span style={{ display: "block" }}>
      <span style={{ color: REMINDER.text, fontWeight: 600 }}>{r.label}</span>
      <span style={{ color: COLORS.textMuted, fontSize: "14px" }}>
        {" — "}
        {when}
      </span>
    </span>
  );
}

// One date. Phones show the English date and dots. Laptops show everything else
// too, as far as the box has room for it: src/index.css measures the box.
function Day({
  day,
  tamil,
  fullName,
  reminders,
  isToday,
  isSelected,
  onClick,
}) {
  const count = reminders.length;
  const showsMonth = count === 0 && (day === 1 || tamil.day === 1);
  const quiet = { color: isSelected ? SELECTED.text : COLORS.textMuted };
  const strong = { color: isSelected ? SELECTED.text : REMINDER.text };
  return (
    <div className="day-box">
      <button
        type="button"
        className={isToday ? "day day-today" : "day"}
        aria-label={fullName}
        aria-pressed={isSelected}
        aria-current={isToday ? "date" : undefined}
        onClick={onClick}
        style={{
          background: isSelected
            ? SELECTED.bg
            : count > 0
              ? REMINDER.bg
              : "transparent",
          ...(isToday && { border: `2px solid ${SELECTED.bg}` }),
        }}
      >
        <span
          className="day-number"
          style={{
            color: isSelected ? SELECTED.text : isToday ? SELECTED.bg : "inherit",
          }}
        >
          {day}
        </span>
        {count > 0 && (
          <>
            <span className="day-dots">
              {reminders.slice(0, 3).map((r) => (
                <span
                  key={r.id}
                  style={{
                    width: "6px",
                    height: "6px",
                    borderRadius: "50%",
                    background: isSelected ? SELECTED.text : REMINDER.dot,
                  }}
                />
              ))}
            </span>
            {/* The box shows one name or two, so there are two counts. */}
            {count > 1 && (
              <span className="day-more day-more-one" style={strong}>
                +{count - 1}
              </span>
            )}
            {count > 2 && (
              <span className="day-more day-more-two" style={strong}>
                +{count - 2}
              </span>
            )}
            <span className="day-names" style={strong}>
              {reminders.slice(0, 2).map((r) => (
                <span key={r.id} className="day-name">
                  {r.label}
                </span>
              ))}
            </span>
          </>
        )}
        {showsMonth && (
          <span className="day-month" style={quiet}>
            {MONTH_TAMIL_TO_SCRIPT[tamil.month]}
          </span>
        )}
        <span className="day-tamil" style={quiet}>
          {tamil.day}
        </span>
      </button>
    </div>
  );
}
