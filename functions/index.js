// ===========================================================================
// functions/index.js
//
// Daily reminder digest.
//
// Wakes at the top of every hour. For each user who has opted into email,
// once their OWN local clock has passed 06:00, it writes ONE message into the
// `mail` collection listing the reminders that fall on their local "today"
// and have not already been mailed today, leaving out any the user has
// switched off (`emailMe: false`, see emailFilter.js). The Firebase Trigger
// Email extension watches `mail` and sends via Brevo SMTP — nothing here talks
// to SMTP.
//
// That is the OLD way. The NEW way, in directEmails.js, sends straight to Brevo
// and has early emails too. The setting EMAIL_DIRECT_FOR decides who is on it
// (see emailWay.js), and each user goes through exactly one of the two.
//
// Why hourly, not a single 06:00 run:
//   - "today" and "06:00" are resolved in each user's stored timezone
//     (users/{uid}.timezone, written by src/firebase/userProfile.js), so one
//     fixed-time run cannot serve every zone;
//   - a reminder added during the day still goes out that day — a send
//     records which reminder IDs it covered, and a later run the same day
//     mails only what is new.
//
// Reminders carry an `occurrences` array of ISO dates written by the browser
// (see src/utils/buildOccurrences.js). The server never computes Tamil dates.
// ===========================================================================

const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret, defineString } = require("firebase-functions/params");
const { setGlobalOptions } = require("firebase-functions");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const { connectToBrevo } = require("./brevo");
const { keepTodayOpen, sendDirectEmails } = require("./directEmails");
const { remindersToEmail } = require("./emailFilter");
const { readEmailWay } = require("./emailWay");
const { getMyKey, hideSavedWishes } = require("./wishes");

admin.initializeApp();
const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;

setGlobalOptions({ maxInstances: 10, region: "asia-south1" });

// Who gets their emails the new way: empty for nobody, one user ID, or "all".
const EMAIL_DIRECT_FOR = defineString("EMAIL_DIRECT_FOR", { default: "" });
// What the function shows Brevo to get a pass, a new one in every run.
const BREVO_CLIENT_ID = defineSecret("BREVO_CLIENT_ID");
const BREVO_CLIENT_SECRET = defineSecret("BREVO_CLIENT_SECRET");

// Fallback zone for a profile whose `timezone` is missing or unparseable.
const TIMEZONE = "Asia/Kolkata";

// A user's digest goes out on the first hourly run at or after this local hour.
const SEND_HOUR = 6;

// Today's date as YYYY-MM-DD in the given zone. en-CA formats exactly as
// YYYY-MM-DD, matching the strings stored in `occurrences`. Throws RangeError
// on an unknown time zone.
function todayIso(timeZone = TIMEZONE) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

// Current hour 0-23 in the given zone. Throws RangeError on an unknown zone.
// `% 24` guards the ICU quirk where midnight can format as "24" under h23.
function hourInZone(timeZone = TIMEZONE) {
  return (
    Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone,
        hour: "2-digit",
        hourCycle: "h23",
      }).format(new Date()),
    ) % 24
  );
}

// Escapes text before it's interpolated into the HTML email body. Reminder
// fields (label, tamilMonth, tamilStar, alertMessage) are plain client-writable
// Firestore strings with no server-side validation against the app's own
// dropdown lists, so they're treated as untrusted here.
function escapeHtml(str) {
  return String(str).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}

// Plain-text and HTML bodies for one user's digest.
function buildMessage(displayName, reminders, isoDate) {
  const niceDate = new Date(isoDate).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const lines = reminders.map((r) => {
    const label = String(r.label || "Reminder");
    const detail =
      r.type === "tamil"
        ? `${r.tamilMonth} · ${r.tamilStar}`
        : r.occasion === "anniversary"
          ? "Anniversary"
          : "Birthday";
    const note = r.alertMessage ? ` — ${r.alertMessage}` : "";
    return { label, detail, note };
  });

  const text =
    `Today, ${niceDate}:\n\n` +
    lines.map((l) => `• ${l.label} (${l.detail})${l.note}`).join("\n") +
    `\n\n— Ninaivootal`;

  const html =
    `<p>Today, ${niceDate}:</p><ul>` +
    lines
      .map(
        (l) =>
          `<li><strong>${escapeHtml(l.label)}</strong> <span style="color:#666">(${escapeHtml(l.detail)})</span>${escapeHtml(l.note)}</li>`,
      )
      .join("") +
    `</ul><p style="color:#999;font-size:12px">— Ninaivootal</p>`;

  // Strip CR/LF from a label before it reaches the subject header — a
  // reminder label is free text, and an unescaped newline there is a classic
  // SMTP header-injection vector.
  const subject =
    reminders.length === 1
      ? `Today: ${lines[0].label.replace(/[\r\n]+/g, " ")}`
      : `Today: ${reminders.length} reminders`;

  return { subject, text, html };
}

// The old way: the actual work of one hourly run, for everybody who is not on the
// new way.
async function sendDigests(isDirect) {
  logger.info("Digest run starting", { at: new Date().toISOString() });

  const users = await db
    .collection("users")
    .where("notifyByEmail", "==", true)
    .get();

  let sent = 0;
  let skipped = 0;

  for (const userDoc of users.docs) {
    if (isDirect(userDoc.id)) continue;
    try {
      const profile = userDoc.data();

      // The send-to address comes from Firebase Auth, not the Firestore
      // profile — profile.email is a plain client-writable field, so trusting
      // it would let a user redirect their own digest to any address. A
      // profile can outlive its Auth record (e.g. the account was deleted), so
      // a lookup failure is a skip, not a crash.
      let authEmail;
      try {
        authEmail = (await admin.auth().getUser(userDoc.id)).email;
      } catch (err) {
        logger.warn("Could not resolve Auth user, skipping", {
          uid: userDoc.id,
          err: err.message,
        });
        continue;
      }
      if (!authEmail) {
        logger.warn("User has no email on their Auth record, skipping", {
          uid: userDoc.id,
        });
        continue;
      }

      // Resolve "today" and the local hour in the user's own zone; fall back to
      // Asia/Kolkata if the stored zone is missing or rejected by Intl.
      let isoDate;
      let localHour;
      try {
        isoDate = todayIso(profile.timezone);
        localHour = hourInZone(profile.timezone);
      } catch {
        isoDate = todayIso();
        localHour = hourInZone();
      }

      // Too early where this user is — a later hourly run will catch them. A
      // non-integer hour (an ICU regression, never seen in practice) fails
      // closed: skip rather than risk mailing at the wrong time of day.
      if (!Number.isInteger(localHour) || localHour < SEND_HOUR) {
        skipped++;
        continue;
      }

      const reminders = await userDoc.ref
        .collection("reminders")
        .where("occurrences", "array-contains", isoDate)
        .get();
      if (reminders.empty) continue;

      // Reminder IDs already mailed to this user today. Current shape is
      // `lastNotified: { date, sentIds }`. The pre-v1.4.1 shape was a bare
      // `lastNotifiedDate` string with no per-reminder detail — if it is today,
      // treat every reminder due today as already sent.
      const ln = profile.lastNotified;
      let sentIds = [];
      if (ln && ln.date === isoDate && Array.isArray(ln.sentIds)) {
        sentIds = ln.sentIds;
      } else if (!ln && profile.lastNotifiedDate === isoDate) {
        sentIds = reminders.docs.map((d) => d.id);
      }

      const fresh = remindersToEmail(reminders.docs, sentIds);
      if (fresh.length === 0) {
        skipped++;
        continue;
      }

      const { subject, text, html } = buildMessage(
        profile.displayName,
        fresh.map((d) => d.data()),
        isoDate,
      );

      // The Trigger Email extension sends whatever lands here.
      await db.collection("mail").add({
        to: [authEmail],
        message: { subject, text, html },
      });

      // Record the union of prior + just-sent IDs, and drop the legacy string.
      // Written only after the mail write succeeds, so a failure retries next run.
      await userDoc.ref.update({
        lastNotified: {
          date: isoDate,
          sentIds: sentIds.concat(fresh.map((d) => d.id)),
        },
        lastNotifiedDate: FieldValue.delete(),
      });
      sent++;
    } catch (err) {
      // One user's bad data must not stop everyone else's digest.
      logger.error("Digest failed for user, continuing", {
        uid: userDoc.id,
        err: err.message,
      });
    }
  }

  logger.info("Digest run finished", { users: users.size, sent, skipped });
  return { users: users.size, sent, skipped };
}

// The new way, for the users that `way` names.
async function sendDirectly(way, startedAt) {
  if (way.onlyUser && !(await db.doc(`users/${way.onlyUser}`).get()).exists) {
    logger.error("EMAIL_DIRECT_FOR is not the ID of a user");
    return;
  }
  const { brevo, status } = await connectToBrevo(
    BREVO_CLIENT_ID.value().trim(),
    BREVO_CLIENT_SECRET.value().trim(),
  );
  if (!brevo) {
    logger.error("Brevo gave no pass", { status });
    await keepTodayOpen({ db, isDirect: way.isDirect, log: logger });
    return;
  }
  await sendDirectEmails({
    db,
    auth: admin.auth(),
    brevo,
    remove: FieldValue.delete(),
    isDirect: way.isDirect,
    startedAt,
    log: logger,
  });
}

// Top of every hour; the user's own hour is checked for each user. Never repeated
// after a failure: the next hour does that.
exports.dailyDigest = onSchedule(
  {
    schedule: "0 * * * *",
    timeZone: TIMEZONE,
    region: "asia-south1",
    timeoutSeconds: 540,
    retryCount: 0,
    secrets: [BREVO_CLIENT_ID, BREVO_CLIENT_SECRET],
  },
  async () => {
    const startedAt = Date.now();
    // Read once, so that nobody can change sides during a run.
    const way = readEmailWay(EMAIL_DIRECT_FOR.value());
    if (way.isMistake) {
      logger.error("EMAIL_DIRECT_FOR must be empty, one user ID or all");
    }
    try {
      await sendDigests(way.isDirect);
    } finally {
      // Also when the old way failed.
      if (way.anybody) await sendDirectly(way, startedAt);
    }
  },
);

// Hidden wishes. They are in wishes.js, and have nothing to do with the emails.
exports.getMyKey = getMyKey;
exports.hideSavedWishes = hideSavedWishes;
