// ===========================================================================
// functions/emailMessage.js
// The words and the look of one reminder email. No Firebase code and no packages,
// so `npm test` can check it.
//
// buildMessage(items, todayIso) -> { subject, preheader, text, html }, or null
// when there is nothing to send.
//   items: [{ reminder, date }], `date` being the day it falls on ("YYYY-MM-DD").
//   A date after today makes it an early reminder.
//
// All words in a reminder were typed by a user, so they are cleaned, shortened and
// escaped here.
// ===========================================================================

const APP_URL = "https://tamil-calendar-b4044.web.app";
const APP_NAME_TAMIL = "நினைவூட்டல்கள்";

// Gmail hides the end of an email over 102 KB. These keep the longest one under it.
const MAX_ITEMS = 30;
const MAX_LABEL = 100;
const MAX_NOTE = 200;
const MAX_NAME_IN_SUBJECT = 40;

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// Copied from src/data/tamilMonths.js and nakshatras.js, which can't be deployed with
// the function; tests/emailMessage.test.js fails if they differ. Two lists, because
// "Chithirai" and "Karthigai" are both a month and a star. Maps, so that a value
// such as "constructor" finds nothing.
const MONTH_SCRIPT = new Map(Object.entries({
  Chithirai: "சித்திரை", Vaikasi: "வைகாசி", Aani: "ஆனி", Aadi: "ஆடி",
  Avani: "ஆவணி", Purattasi: "புரட்டாசி", Aippasi: "ஐப்பசி", Karthigai: "கார்த்திகை",
  Margazhi: "மார்கழி", Thai: "தை", Maasi: "மாசி", Panguni: "பங்குனி",
}));
const STAR_SCRIPT = new Map(Object.entries({
  Ashwini: "அசுவினி", Bharani: "பரணி", Karthigai: "கார்த்திகை", Rohini: "ரோகிணி",
  Mrigashirsham: "மிருகசீரிடம்", Thiruvathirai: "திருவாதிரை", Punarpoosam: "புனர்பூசம்",
  Poosam: "பூசம்", Ayilyam: "ஆயில்யம்", Magham: "மகம்", Pooram: "பூரம்",
  Uthiram: "உத்திரம்", Hastham: "அஸ்தம்", Chithirai: "சித்திரை", Swathi: "சுவாதி",
  Visakam: "விசாகம்", Anusham: "அனுஷம்", Kettai: "கேட்டை", Moolam: "மூலம்",
  Pooradam: "பூராடம்", Uthiradam: "உத்திராடம்", Thiruvonam: "திருவோணம்",
  Avittam: "அவிட்டம்", Sathayam: "சதயம்", Poorattathi: "பூரட்டாதி",
  Uthirattathi: "உத்திரட்டாதி", Revathi: "ரேவதி",
}));

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

// One line of ordinary text. Line breaks could add a header to the email, and the
// characters that change the reading direction could disguise a name. The joiners
// that Tamil and emoji need (U+200C, U+200D) are kept.
function clean(value) {
  return String(value ?? "")
    .toWellFormed()
    .replace(/[\p{Cc}\u2028\u2029]+/gu, " ")
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Cut between whole letters: a Tamil letter or an emoji can be several characters.
const LETTERS = new Intl.Segmenter("ta", { granularity: "grapheme" });
function shorten(text, max) {
  if (text.length <= max) return text;
  let cut = "";
  for (const { segment } of LETTERS.segment(text)) {
    if (cut.length + segment.length > max - 1) break;
    cut += segment;
  }
  return `${cut.trimEnd()}…`;
}

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => ENTITIES[c]);

// "Amma's birthday", "Amma's birthday and Appa's anniversary" or
// "Amma's birthday and 3 more"
function listEvents(items) {
  const names = [
    ...new Set(items.map((i) => eventName(shorten(i.label, MAX_NAME_IN_SUBJECT), i.kind))),
  ];
  if (names.length <= 2) return names.join(" and ");
  return `${names[0]} and ${names.length - 1} more`;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

// Midnight in London for every date, so that days can be subtracted. Null if it is
// not a real date.
function parseIso(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  return !isNaN(date) && date.toISOString().startsWith(iso) ? date : null;
}

// "Wednesday, 9 December", with the year only when it is not this year.
function dateInWords(date, today) {
  const words = `${DAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
  const year = date.getUTCFullYear();
  return year === today.getUTCFullYear() ? words : `${words} ${year}`;
}

function whenInWords(days) {
  const names = { 0: "Today", 1: "Tomorrow", 7: "In 1 week", 14: "In 2 weeks", 30: "In 1 month" };
  return names[days] ?? `In ${days} days`;
}

// ---------------------------------------------------------------------------
// One reminder
// ---------------------------------------------------------------------------

// The same rules as yearsAt() in src/utils/reminderDates.js, and a test compares them.
function yearsOn({ type, day, month, year, occasion }, date, today) {
  if (type !== "dob") return null;
  if (!Number.isInteger(year) || year < 1000) return null; // "90" typed for 1990
  if (occasion !== "anniversary" && year > today.getUTCFullYear()) return null;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > daysInMonth) return null; // 29 February in an ordinary year
  const years = date.getUTCFullYear() - year;
  return years > 0 ? years : null;
}

const KINDS = {
  star: { words: "Tamil star birthday", icon: "⭐" },
  anniversary: { words: "anniversary", icon: "💐" },
  birthday: { words: "birthday", icon: "🎂" },
};
function kindOf({ type, occasion }) {
  if (type === "tamil") return "star";
  return occasion === "anniversary" ? "anniversary" : "birthday";
}

// "Amma's birthday". People also type names such as "Amma Birthdate", where that
// would read badly, so:
//   the name already says it:         "Amma Birthdate"
//   it says something else, is not in
//   English letters, or ends oddly:   "Amma Birthdate (Tamil star birthday)"
const SAYS_BIRTHDAY = /\b(birth\s?-?(day|date)|b'?day|dob)\b/i;
const SAYS_ANNIVERSARY = /\b(anniversary|wedding)\b/i;
function eventName(label, kind) {
  const { words } = KINDS[kind];
  const birthday = SAYS_BIRTHDAY.test(label);
  const anniversary = SAYS_ANNIVERSARY.test(label);
  if (kind === "birthday" && birthday) return label;
  if (kind === "anniversary" && anniversary) return label;
  const plain = /[a-z]$/i.test(label) && !/[^\u0000-\u024f]/.test(label);
  if (plain && !birthday && !anniversary) return `${label}'s ${words}`;
  return `${label} (${words[0].toUpperCase()}${words.slice(1)})`;
}

// "Turning 60" or "60 years", when the year is saved.
function ageInWords(reminder, date, today) {
  const years = yearsOn(reminder, date, today);
  if (!years) return "";
  if (kindOf(reminder) === "birthday") return `Turning ${years}`;
  return years === 1 ? "1 year" : `${years} years`;
}

// "மார்கழி · ரோகிணி", as in the Reminders list.
function starInWords({ type, tamilMonth, tamilStar }) {
  if (type !== "tamil") return "";
  const month = MONTH_SCRIPT.get(tamilMonth) ?? shorten(clean(tamilMonth), 30);
  const star = STAR_SCRIPT.get(tamilStar) ?? shorten(clean(tamilStar), 30);
  return [month, star].filter(Boolean).join(" · ");
}

// The user's own note. The app fills an empty one with "Amma's birthday!", which
// only repeats the lines above it (automaticMessage in AddReminder.jsx).
function ownNote({ type, occasion, label, alertMessage }) {
  const kind =
    type === "tamil" ? "star birthday" : occasion === "anniversary" ? "anniversary" : "birthday";
  const note = clean(alertMessage);
  if (note === clean(`${label}'s ${kind}!`) || note === clean(label)) return "";
  return shorten(note, MAX_NOTE);
}

// ---------------------------------------------------------------------------
// The HTML. Tables and inline styles only, and no images: email apps drop the rest.
// Every colour pair still reads well when a phone in dark mode inverts it.
// ---------------------------------------------------------------------------
const NAVY = "#1a3a5c";
const BLUE = "#2c6ba6";
const LIGHT_BLUE = "#e6f1fb";
const LINE = "#6f9cc8";
const TEXT = "#222222";
const GREY = "#5f6368";
const FONT = "font-family:Roboto,Arial,'Noto Sans Tamil',sans-serif";

function itemHtml(item, big, first) {
  const lines = [
    `<div dir="auto" style="font-size:${big ? 26 : 20}px;line-height:1.35;font-weight:bold;color:${NAVY}"><span aria-hidden="true">${KINDS[item.kind].icon}</span> ${escapeHtml(item.event)}</div>`,
  ];
  if (item.age) lines.push(`<div style="padding-top:4px">${item.age}</div>`);
  if (item.star) lines.push(`<div lang="ta" style="padding-top:4px">${escapeHtml(item.star)}</div>`);
  if (item.note) {
    lines.push(`<div style="padding-top:12px;font-size:15px;color:${GREY}">Your note</div><div dir="auto">${escapeHtml(item.note)}</div>`);
  }
  const line = first ? "" : `border-top:1px solid ${LINE};`;
  return `<tr><td style="${line}padding:16px;font-size:18px;line-height:1.5;color:${TEXT};overflow-wrap:anywhere;word-break:break-word">${lines.join("")}</td></tr>`;
}

function groupHtml(group) {
  // The line keeps the box visible in dark mode, where light blue is almost black.
  const box = `background-color:${group.days === 0 ? LIGHT_BLUE : "#ffffff"};border:1px solid ${LINE}`;
  return `<tr><td style="padding:20px 16px 0">
<h2 style="margin:0;padding-bottom:10px;font-size:18px;line-height:1.4;font-weight:normal;color:${TEXT}"><b style="color:${NAVY}">${group.when}</b>, ${group.date}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="table-layout:fixed;border-collapse:separate;border-radius:10px;${box}">
${group.items.map((item, i) => itemHtml(item, group.items.length === 1, i === 0)).join("\n")}
</table>
</td></tr>`;
}

function pageHtml({ subject, preheader, groups, extra, footer }) {
  const extraHtml = extra.map(
    (line) => `<tr><td style="padding:14px 16px 0;font-size:18px;line-height:1.5;color:${TEXT}">${line}</td></tr>`,
  );
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#ffffff">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(preheader)}</div>
<div lang="en" style="${FONT}">
<table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;margin:0 auto;table-layout:fixed;background-color:#ffffff;${FONT}">
<tr><td lang="ta" style="padding:10px 16px;background-color:${NAVY};font-size:18px;line-height:1.6;font-weight:bold;color:#ffffff">${APP_NAME_TAMIL}</td></tr>
${groups.map(groupHtml).concat(extraHtml).join("\n")}
<tr><td style="padding:22px 16px 0">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-radius:8px;background-color:${BLUE}"><a href="${APP_URL}/calendar" style="display:inline-block;padding:13px 26px;font-size:18px;line-height:1.3;font-weight:bold;color:#ffffff;text-decoration:none">Open Ninaivootal</a></td></tr></table>
</td></tr>
<tr><td style="padding:24px 16px;font-size:15px;line-height:1.5;color:${GREY}"><div style="padding-bottom:6px">${footer}</div></td></tr>
</table>
</div>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// The whole email
// ---------------------------------------------------------------------------
function buildMessage(items, todayIso) {
  const today = parseIso(todayIso);
  if (!today) throw new RangeError("todayIso must be YYYY-MM-DD");

  const all = items
    .map(({ reminder, date: iso }) => {
      const date = parseIso(iso);
      return date && { reminder, date, days: Math.round((date - today) / 86400000) };
    })
    .filter((i) => i && i.days >= 0)
    .sort((a, b) => a.days - b.days)
    .map(({ reminder, date, days }) => {
      const label = shorten(clean(reminder.label) || "Reminder", MAX_LABEL);
      const kind = kindOf(reminder);
      return {
        days, label, kind,
        date: dateInWords(date, today),
        event: eventName(label, kind),
        age: ageInWords(reminder, date, today),
        star: starInWords(reminder),
        note: ownNote(reminder),
      };
    });
  if (all.length === 0) return null;

  // One group for each day, the nearest first.
  const groups = [];
  for (const item of all.slice(0, MAX_ITEMS)) {
    if (groups.at(-1)?.days !== item.days) {
      groups.push({ days: item.days, when: whenInWords(item.days), date: item.date, items: [] });
    }
    groups.at(-1).items.push(item);
  }

  // The subject is about today, if anything is. The rest is in the preheader, the
  // grey words after the subject in the inbox.
  const [first] = all;
  const main = all.filter((i) => i.days === first.days);
  const later = all.filter((i) => i.days !== first.days);
  const mixedEarly = first.days > 0 && later.length > 0;
  const subject = mixedEarly
    ? `Coming up: ${listEvents(all)}`
    : `${whenInWords(first.days)}: ${listEvents(main)}`;
  const preheader = [
    main.length === 1 && !mixedEarly && first.age ? `${first.age}.` : "",
    `${mixedEarly ? `${whenInWords(first.days)}: ${listEvents(main)}` : first.date}.`,
    later.length > 0 ? `${whenInWords(later[0].days)}: ${listEvents(later.filter((i) => i.days === later[0].days))}.` : "",
  ].filter(Boolean).join(" ");

  const extra = [];
  if (all.length > MAX_ITEMS) {
    extra.push(`And ${all.length - MAX_ITEMS} more. Open Ninaivootal to see them all.`);
  }
  if (first.days > 0) {
    extra.push(
      all.length === 1
        ? "This is an early reminder. We will email you again on the day."
        : "These are early reminders. We will email you again on the day of each one.",
    );
  }

  const settings = `${APP_URL}/settings`;
  const stopWords = "To stop these emails, turn them off in";

  const itemText = (i) =>
    [i.event, i.age, i.star, i.note && `Your note: ${i.note}`].filter(Boolean).join("\n");
  const text = [
    ...groups.map((g) => `${g.when}, ${g.date}\n\n${g.items.map(itemText).join("\n\n")}`),
    ...extra,
    `Open Ninaivootal: ${APP_URL}/calendar`,
    `${stopWords} Settings: ${settings}`,
  ].join("\n\n");

  const html = pageHtml({
    subject, preheader, groups, extra,
    footer: `${stopWords} <a href="${settings}" style="color:${BLUE};text-decoration:underline">Settings</a>.`,
  });
  return { subject, preheader, text, html };
}

module.exports = { buildMessage };
