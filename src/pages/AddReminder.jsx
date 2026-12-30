// ===========================================================================
// src/pages/AddReminder.jsx
// Add OR edit a reminder. Logo-derived blue/navy palette via theme/colors.
//   Add:  /reminders/add        Edit: /reminders/add?edit=<id>
// On success -> /reminders/list.
// Opened from a day of the calendar (`calendarDate` in the history entry), it goes
// back to that day instead, and a new reminder starts with its day and month.
// ===========================================================================

import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { NAKSHATRAS, NAK_TAMIL_TO_SCRIPT } from "../data/nakshatras";
import { TAMIL_MONTHS, MONTH_TAMIL_TO_SCRIPT } from "../data/tamilMonths";
import {
  addReminder,
  getReminder,
  newReminderRef,
  updateReminder,
} from "../firebase/reminders";
import { getUserProfile } from "../firebase/userProfile";
import { lockForSaving } from "../firebase/wishKey";
import { useOpenedWish } from "../hooks/useOpenedWish";
import { buildOccurrences } from "../utils/buildOccurrences";
import { MONTHS_EN } from "../utils/fullDate";
import {
  DEFAULT_STAR_REPEAT,
  daysInMonth,
  isValidDayMonth,
  nextReminderDate,
  parseIso,
  reminderDatesInYear,
  yearProblem,
} from "../utils/reminderDates";
import Button from "../components/Button";
import ChoiceButton from "../components/ChoiceButton";
import Choices from "../components/Choices";
import EarlyEmail from "../components/EarlyEmail";
import Field from "../components/Field";
import LoadError from "../components/LoadError";
import Page from "../components/Page";
import SwitchRow from "../components/SwitchRow";
import WishFields from "../components/WishFields";
import { COLORS } from "../theme/colors";
import { formBox, formNote } from "../theme/formStyles";
import { readEarlyDays } from "../utils/earlyEmail";
import { readPhone, showPhone } from "../utils/phoneNumber";
import { hasWish, isSameWish, wishToOpen } from "../utils/savedWish";
import { forgetDraft } from "../utils/wishDraft";
import { wholeLetters } from "../utils/wishLinks";

// The message used when the user leaves "Note to myself" blank.
function automaticMessage({ type, occasion, label }) {
  if (type === "tamil") return `${label}'s star birthday!`;
  return `${label}'s ${occasion === "anniversary" ? "anniversary" : "birthday"}!`;
}

// The wish to save, or what is wrong with it: { wish } or { problems }.
function readWish({ by, phone: typedPhone, text: typedText }) {
  const problems = {};
  const phone = readPhone(typedPhone);
  if (phone === undefined) {
    problems.phone = "Please check this phone number.";
  } else if (phone === null && by === "sms") {
    problems.phone = "Please enter a phone number for SMS.";
  }
  const text = wholeLetters(typedText).trim();
  if (!text) problems.text = "Please write your wish.";
  return Object.keys(problems).length > 0
    ? { problems }
    : { wish: { by, phone, text } };
}

// A saved wish as it stands in the boxes of the form.
const asTyped = ({ by, phone, text }) => ({
  by,
  phone: phone ? showPhone(phone) : "",
  text,
});

// What is wrong with the date, or "" if nothing is. `year` is optional.
function dateProblem({ day, month, year, occasion }) {
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    return "Please enter a valid day (1–31).";
  }
  if (!isValidDayMonth(day, month)) {
    // 2000 was a leap year, so February counts as 29 here.
    return `${MONTHS_EN[month - 1]} has only ${daysInMonth(2000, month)} days.`;
  }
  return year == null ? "" : yearProblem({ day, month, year, occasion });
}

// The key is new each time the form is opened, so "+ Add" in the laptop menu always
// empties it.
export default function AddReminder() {
  const [params] = useSearchParams();
  const { key, state } = useLocation();
  return (
    <ReminderForm
      key={key}
      editId={params.get("edit")}
      calendarDate={state?.calendarDate}
    />
  );
}

function ReminderForm({ editId, calendarDate }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const startDate = calendarDate && !editId ? parseIso(calendarDate) : null;

  const [type, setType] = useState("dob");
  const [occasion, setOccasion] = useState("birthday");
  const [label_, setLabel] = useState("");
  const [day, setDay] = useState(
    startDate ? String(startDate.getDate()) : "",
  );
  const [month, setMonth] = useState(
    startDate ? String(startDate.getMonth() + 1) : "1",
  );
  const [year, setYear] = useState("");
  const [tamilMonth, setTamilMonth] = useState(TAMIL_MONTHS[0].tamil);
  const [tamilStar, setTamilStar] = useState(NAKSHATRAS[0].tamil);
  const [starRepeat, setStarRepeat] = useState(DEFAULT_STAR_REPEAT);
  const [alertMessage, setAlertMessage] = useState("");
  const [emailMe, setEmailMe] = useState(true);
  // Kept, and saved, while the switch above is off.
  const [earlyDays, setEarlyDays] = useState(null);
  const [allEmailOff, setAllEmailOff] = useState(false);
  const [wishOn, setWishOn] = useState(false);
  // The reminder as it was saved, for its wish: the boxes start with that one.
  const [saved, setSaved] = useState(null);
  const hadWish = Boolean(saved && hasWish(saved));
  const opened = useOpenedWish(user?.uid, editId, saved && wishToOpen(saved));
  const savedWish = saved?.wish || opened.wish;
  const isWishOpen = !hadWish || Boolean(savedWish);
  // As it was typed, or null before that. Kept while the switch is off, until the form
  // is saved.
  const [typedWish, setTypedWish] = useState(null);
  const wish =
    typedWish ??
    (savedWish ? asTyped(savedWish) : { by: "whatsapp", phone: "", text: "" });
  // Whether a save with a changed wish was tried. If its answer got lost, the database may
  // have that wish, so from then on every save says which wish it is.
  const triedWish = useRef(false);
  const [wishProblems, setWishProblems] = useState({});
  const phoneBox = useRef(null);
  const wishBox = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!!editId);
  const [loadError, setLoadError] = useState("");
  // Made on the first save and kept, so trying again can't add a second copy.
  const newRef = useRef(null);
  // Whether this form is still open, so it goes back to the calendar only once.
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  // Back to the calendar this form was opened from. The entry before this one is
  // that calendar, on the same date. Another date takes the place of this form,
  // so the browser's Back never leads to a saved form.
  function returnToCalendar(date = calendarDate) {
    if (!isOpen.current) return;
    isOpen.current = false;
    if (date === calendarDate) navigate(-1);
    else navigate("/calendar", { replace: true, state: { focusDate: date } });
  }

  // Leaving without saving.
  function close(otherwise) {
    if (calendarDate) returnToCalendar();
    else navigate(otherwise);
  }

  // The date to show after saving: the same one, unless the reminder moved.
  function dateAfterSaving(reminder) {
    const year = parseIso(calendarDate).getFullYear();
    if (reminderDatesInYear(reminder, year).includes(calendarDate)) {
      return calendarDate;
    }
    return nextReminderDate(reminder) ?? calendarDate;
  }

  // Only for the note under the email switch, so the form works without it.
  useEffect(() => {
    if (!user) return;
    getUserProfile(user.uid)
      .then((p) => setAllEmailOff(p?.notifyByEmail === false))
      .catch((e) => console.error(e));
  }, [user]);

  useEffect(() => {
    if (!editId || !user) return;
    setLoading(true);
    getReminder(user.uid, editId)
      .then((r) => {
        if (!r) {
          setLoadError("Reminder not found.");
          return;
        }
        setType(r.type);
        setLabel(r.label || "");
        // Leave an automatic message blank, so it is written again on save and
        // follows a changed name. Messages the user wrote are kept.
        setAlertMessage(
          r.alertMessage === automaticMessage(r) ? "" : r.alertMessage || "",
        );
        setEmailMe(r.emailMe !== false); // missing means on
        setEarlyDays(readEarlyDays(r.earlyDays));
        setSaved(r);
        setWishOn(hasWish(r));
        if (r.type === "dob") {
          setOccasion(r.occasion || "birthday");
          setDay(r.day != null ? String(r.day) : "");
          setMonth(r.month != null ? String(r.month) : "1");
          setYear(r.year != null ? String(r.year) : "");
        } else {
          setTamilMonth(r.tamilMonth || TAMIL_MONTHS[0].tamil);
          setTamilStar(r.tamilStar || NAKSHATRAS[0].tamil);
          setStarRepeat(r.starRepeat || DEFAULT_STAR_REPEAT);
        }
      })
      .catch((e) => {
        console.error(e);
        setLoadError(
          "Could not load this reminder. Please check your connection and try again.",
        );
      })
      .finally(() => setLoading(false));
  }, [editId, user]);

  async function handleSave() {
    setError("");
    setWishProblems({});
    if (!label_.trim()) {
      setError("Please enter a label / name.");
      return;
    }

    let payload;
    if (type === "dob") {
      const d = Number(day);
      const mo = Number(month);
      const yr = year ? Number(year) : null;
      const problem = dateProblem({ day: d, month: mo, year: yr, occasion });
      if (problem) {
        setError(problem);
        return;
      }
      payload = {
        type: "dob",
        occasion,
        label: label_.trim(),
        day: d,
        month: mo,
        year: yr,
      };
    } else {
      if (!tamilMonth || !tamilStar) {
        setError("Please choose Tamil month and star.");
        return;
      }
      payload = {
        type: "tamil",
        label: label_.trim(),
        tamilMonth,
        tamilStar,
        starRepeat,
      };
    }
    payload.alertMessage = alertMessage.trim() || automaticMessage(payload);
    payload.emailMe = emailMe;
    payload.earlyDays = earlyDays;

    // A wish that the user did not change is not in the save at all. So it needs no key,
    // and a form that was open for long can't put an older wish back. One that is not
    // open can't have been changed.
    let newWish = null;
    if (wishOn && isWishOpen) {
      const { wish: toSave, problems } = readWish(wish);
      if (problems) {
        setWishProblems(problems);
        (problems.phone ? phoneBox : wishBox).current.focus();
        return;
      }
      const isChanged = !savedWish || !isSameWish(toSave, savedWish);
      if (isChanged || triedWish.current) newWish = toSave;
    } else if (wishOn && triedWish.current) {
      // Switched off, not saved, and on again, without ever being open.
      payload.wish = null;
      payload.wishHidden = saved.wishHidden;
    } else if (!wishOn && (hadWish || !editId || triedWish.current)) {
      payload.wish = null; // these delete the number and the text
      payload.wishHidden = null;
      if (hadWish) payload.wishDoneFor = null;
    }

    setSaving(true);
    try {
      // Compute the next few occurrence dates and store them alongside the
      // reminder, so Phase 2's scheduled function can query by date without
      // running panchangam calculations server-side. Done inside the try block
      // so an unexpected error shows a message instead of being lost.
      payload.occurrences = buildOccurrences(payload);

      // Chosen before the wish is locked, because the wish is tied to its reminder.
      if (!editId) newRef.current ??= newReminderRef(user.uid);
      if (newWish) {
        const id = editId ?? newRef.current.id;
        try {
          Object.assign(payload, await lockForSaving(user.uid, id, newWish));
        } catch (e) {
          // Never saved readable instead.
          console.error(e);
          setError(
            "Could not save your wish. Please check your connection and try again.",
          );
          setSaving(false);
          return;
        }
      }

      if ("wish" in payload) triedWish.current = true;
      if (editId) await updateReminder(user.uid, editId, payload);
      else await addReminder(newRef.current, payload);
      if (editId && !wishOn) forgetDraft(editId);
      if (calendarDate) returnToCalendar(dateAfterSaving(payload));
      else navigate("/reminders/list");
    } catch (e) {
      console.error(e);
      setError("Could not save. Please check your connection and try again.");
      setSaving(false);
    }
  }

  // Navy, unlike the kind of reminder above them.
  const navy = { color: COLORS.heading, background: COLORS.navyTint };
  const typeBtn = (value, text) => (
    <ChoiceButton
      chosen={type === value}
      onClick={() => setType(value)}
      disabled={!!editId} // the kind can't change on an edit
    >
      {text}
    </ChoiceButton>
  );
  const occBtn = (value, text) => (
    <ChoiceButton
      {...navy}
      chosen={occasion === value}
      onClick={() => setOccasion(value)}
    >
      {text}
    </ChoiceButton>
  );
  const repeatBtn = (value, text) => (
    <ChoiceButton
      {...navy}
      chosen={starRepeat === value}
      onClick={() => setStarRepeat(value)}
    >
      {text}
    </ChoiceButton>
  );

  // No form without the saved reminder: saving a blank one would replace it.
  if (loadError) {
    return (
      <Page>
        <LoadError
          message={loadError}
          onClose={() => close("/reminders/list")}
        />
      </Page>
    );
  }

  return (
    <Page>
      <Button onClick={() => close(editId ? "/reminders/list" : "/calendar")}>
        ✕ Close
      </Button>

      <h2 style={{ fontSize: "20px", fontWeight: 600, margin: "12px 0" }}>
        {editId ? "Edit Reminder" : "Add a Reminder"}
      </h2>

      {loading ? (
        <p style={formNote}>Loading…</p>
      ) : (
        <>
          <div
            role="group"
            aria-label="Kind of reminder"
            style={{ display: "flex", gap: "8px" }}
          >
            {typeBtn("dob", "Date / Anniversary")}
            {typeBtn("tamil", "Tamil (Star) Birthday")}
          </div>

          <Field text="Name / Label">
            {(id) => (
              <input
                id={id}
                style={formBox}
                value={label_}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={
                  type === "dob" ? "e.g. Amma / Wedding Day" : "e.g. Amma"
                }
              />
            )}
          </Field>

          {type === "dob" ? (
            <>
              <Choices text="Occasion">
                {occBtn("birthday", "🎂 Birthday")}
                {occBtn("anniversary", "💍 Anniversary")}
              </Choices>

              <div style={{ display: "flex", gap: "8px", alignItems: "end" }}>
                <Field text="Day (required)" style={{ flex: 1, minWidth: 0 }}>
                  {(id) => (
                    <input
                      id={id}
                      style={formBox}
                      type="number"
                      min="1"
                      max="31"
                      value={day}
                      onChange={(e) => setDay(e.target.value)}
                      placeholder="Day"
                    />
                  )}
                </Field>
                <Field text="Month (required)" style={{ flex: 2, minWidth: 0 }}>
                  {(id) => (
                    <select
                      id={id}
                      style={formBox}
                      value={month}
                      onChange={(e) => setMonth(e.target.value)}
                    >
                      {MONTHS_EN.map((mn, i) => (
                        <option key={mn} value={i + 1}>
                          {mn}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>

              <Field
                text={
                  occasion === "anniversary"
                    ? "Year of the event (optional — shows Nth anniversary)"
                    : "Birth Year (optional — shows age)"
                }
              >
                {(id) => (
                  <input
                    id={id}
                    style={formBox}
                    type="number"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    placeholder={
                      occasion === "anniversary" ? "e.g. 2010" : "e.g. 1990"
                    }
                  />
                )}
              </Field>
            </>
          ) : (
            <>
              <Field text="Tamil Month (required)">
                {(id) => (
                  <select
                    id={id}
                    style={formBox}
                    value={tamilMonth}
                    onChange={(e) => setTamilMonth(e.target.value)}
                  >
                    {TAMIL_MONTHS.map((mm) => (
                      <option key={mm.tamil} value={mm.tamil}>
                        {mm.tamil} / {MONTH_TAMIL_TO_SCRIPT[mm.tamil]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field text="Star / Nakshatram (required)">
                {(id) => (
                  <select
                    id={id}
                    style={formBox}
                    value={tamilStar}
                    onChange={(e) => setTamilStar(e.target.value)}
                  >
                    {NAKSHATRAS.map((n) => (
                      <option key={n.tamil} value={n.tamil}>
                        {n.tamil} / {NAK_TAMIL_TO_SCRIPT[n.tamil]}
                      </option>
                    ))}
                  </select>
                )}
              </Field>

              <Choices text="If this star comes twice in the month, remind me on">
                {repeatBtn("first", "First date")}
                {repeatBtn("second", "Second date")}
                {repeatBtn("both", "Both dates")}
              </Choices>
              <p style={formNote}>
                Families follow different customs. If you’re not sure, ask your
                elders.
              </p>
            </>
          )}

          <Field text="Note to myself (optional)">
            {(id) => (
              <>
                <input
                  id={id}
                  aria-describedby={`${id}-note`}
                  style={formBox}
                  value={alertMessage}
                  onChange={(e) => setAlertMessage(e.target.value)}
                  placeholder="e.g. Order a cake"
                />
                <p id={`${id}-note`} style={formNote}>
                  Shown on your calendar and in your reminder email. It isn’t
                  part of the wish.
                </p>
              </>
            )}
          </Field>

          <div style={{ marginTop: "16px" }}>
            <SwitchRow
              label="Email me on the day"
              checked={emailMe}
              onChange={setEmailMe}
            />
          </div>
          {emailMe && (
            <EarlyEmail
              days={earlyDays}
              onChange={setEarlyDays}
              reminder={
                type === "dob"
                  ? { type, day: Number(day), month: Number(month) }
                  : { type, tamilMonth, tamilStar, starRepeat }
              }
            />
          )}
          {allEmailOff && (
            <p style={formNote}>
              Email reminders are off in Settings, so no emails will be sent.
            </p>
          )}

          <WishFields
            on={wishOn}
            onSwitch={setWishOn}
            wish={wish}
            onChange={(changes) => {
              setTypedWish({ ...wish, ...changes });
              // "SMS" and "WhatsApp" ask for different numbers.
              setWishProblems({
                phone: "text" in changes ? wishProblems.phone : undefined,
                text: "text" in changes ? undefined : wishProblems.text,
              });
            }}
            problems={wishProblems}
            phoneBox={phoneBox}
            wishBox={wishBox}
            notOpen={
              isWishOpen
                ? null
                : { failed: opened.failed, onTryAgain: opened.tryAgain }
            }
          />

          {error && (
            <p
              style={{
                color: COLORS.dangerText,
                fontSize: "14px",
                marginTop: "10px",
              }}
            >
              {error}
            </p>
          )}

          <Button
            kind="main"
            onClick={handleSave}
            disabled={saving}
            style={{ width: "100%", marginTop: "16px", fontSize: "16px" }}
          >
            {saving ? "Saving…" : editId ? "Update Reminder" : "Save Reminder"}
          </Button>
        </>
      )}
    </Page>
  );
}
