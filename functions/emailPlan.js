// ===========================================================================
// functions/emailPlan.js
// The new way: which reminders go into a user's email now. Rules only, with no
// Firebase code, so `npm test` can check them.
//
// Dates are "YYYY-MM-DD". Every email a reminder gets has a key in `sentEmails`:
//   "2027-01-15_<reminder id>_day"      on the day
//   "2027-01-15_<reminder id>_early7"   7 days before that date
// ===========================================================================

const EARLY_CHOICES = [1, 3, 7, 14, 30]; // also in src/utils/earlyEmail.js
const DAYS_LATE = 3; // an early email that was missed can still go this much later
const KEEP_DAYS = 45;
// Two dates of one star in the same Tamil month are about 27 days apart. Dates of
// different years are never this close.
const PAIR_DAYS = 40;
const ONE_DAY_MS = 86400000;

const toMs = (iso) => Date.parse(`${iso}T00:00:00Z`);
const addDays = (iso, days) =>
  new Date(toMs(iso) + days * ONE_DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((toMs(to) - toMs(from)) / ONE_DAY_MS);

const keyOf = (date, id, kind) => `${date}_${id}_${kind}`;

// A reminder id can have "_" in it; a date and a kind can't.
function readKey(key) {
  return {
    date: key.slice(0, 10),
    id: key.slice(11, key.lastIndexOf("_")),
    kind: key.slice(key.lastIndexOf("_") + 1),
  };
}

// How many earlier days had early emails that may not have gone out. Usually 0.
// `checkedTo` is the last day that was finished.
function missedDays(checkedTo, today) {
  const days = checkedTo ? daysBetween(checkedTo, today) - 1 : 0;
  return days > 0 ? Math.min(DAYS_LATE, days) : 0;
}

// Every date a reminder can have to be in today's email. At most 21, and Firestore
// can search for 30 at once.
function datesToSearch(today, missed) {
  const dates = new Set([today]);
  for (const early of EARLY_CHOICES) {
    for (let late = 0; late <= missed && late < early; late++) {
      dates.add(addDays(today, early - late));
    }
  }
  return [...dates];
}

// With "both dates", only the first of the two gets an early email. The first may no
// longer be in `occurrences`, so what was already sent is looked at too.
function isSecondOfTwo(date, { id, data }, sent, lastNotified) {
  if (data.starRepeat !== "both") return false;
  const isFirst = (other) => other < date && daysBetween(other, date) < PAIR_DAYS;
  return (
    data.occurrences.some(isFirst) ||
    Object.keys(sent)
      .map(readKey)
      .some((key) => key.id === id && isFirst(key.date)) ||
    Boolean(lastNotified?.sentIds?.includes(id) && isFirst(lastNotified.date))
  );
}

// What to send now: [{ key, id, date, days, reminder }]. `days` is 0 for today.
//   reminders     [{ id, data }]
//   sent          `sentEmails`, with what is being sent at this moment
//   lastNotified  the old way's record
//   allSentOn     a day whose emails are all sent, in the record from before v1.4.1
function chooseEmails({ today, missed, reminders, sent, lastNotified, allSentOn }) {
  const isSent = (date, id, kind) =>
    keyOf(date, id, kind) in sent ||
    (kind === "day" &&
      lastNotified?.date === date &&
      Boolean(lastNotified.sentIds?.includes(id)));

  const chosen = [];
  for (const reminder of reminders) {
    const { id, data } = reminder;
    if (data.emailMe === false || !Array.isArray(data.occurrences)) continue;

    const add = (date, days, kind) =>
      chosen.push({ key: keyOf(date, id, kind), id, date, days, reminder: data });

    if (
      data.occurrences.includes(today) &&
      today !== allSentOn &&
      !isSent(today, id, "day")
    ) {
      add(today, 0, "day");
    }

    const early = data.earlyDays;
    if (!EARLY_CHOICES.includes(early)) continue;
    for (let late = 0; late <= missed && late < early; late++) {
      const days = early - late;
      const date = addDays(today, days);
      if (!data.occurrences.includes(date)) continue;
      if (isSent(date, id, `early${early}`)) continue;
      // Not a late one as well, if the choice was changed after an early email.
      if (late > 0 && EARLY_CHOICES.some((e) => isSent(date, id, `early${e}`))) continue;
      if (isSecondOfTwo(date, reminder, sent, lastNotified)) continue;
      add(date, days, `early${early}`);
    }
  }
  return chosen;
}

// Without the entries that are more than 45 days old.
function withoutOld(sent, today) {
  const oldest = addDays(today, -KEEP_DAYS);
  return Object.fromEntries(
    Object.entries(sent).filter(([key]) => readKey(key).date >= oldest),
  );
}

module.exports = {
  EARLY_CHOICES,
  addDays,
  chooseEmails,
  datesToSearch,
  missedDays,
  readKey,
  withoutOld,
};
