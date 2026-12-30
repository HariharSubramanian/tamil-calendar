// ===========================================================================
// functions/directEmails.js
// The new way: one hourly run that sends straight to Brevo. emailPlan.js chooses the
// reminders, emailMessage.js writes the email and brevo.js sends it.
//
// Nobody may get an email twice, and none may get lost, wherever a run stops. So
// each email is first written down as "sending" (the claim), then sent, then written
// down as "sent". If the answer never came, a later run asks Brevo whether an email
// with that claim's tag exists, and only then sends it again.
//
// On users/{uid}:
//   sentEmails    { [key]: { state: "sending", at, tag } or { state: "sent", at } }
//   checkedTo     the last day that was finished, to find early emails that were missed
//   emailStopped  "unsubscribed" after the user pressed Unsubscribe in an email
//   lastNotified  the old way's record. Kept up to date, so it can take over any day
//
// Logs have user IDs and statuses only. Never log an error's own text: it can contain
// a name, an address or the pass. Whatever Hari must look at is an error.
// ===========================================================================

const { randomUUID } = require("node:crypto");
const { buildMessage } = require("./emailMessage");
const {
  addDays,
  chooseEmails,
  datesToSearch,
  missedDays,
  readKey,
  withoutOld,
} = require("./emailPlan");

// "calender" is really how this address is spelled.
const SENDER = { name: "Ninaivootal", email: "ninaivootal.tamilcalender@gmail.com" };
const TIMEZONE = "Asia/Kolkata"; // when the profile has none, or an unknown one
const SEND_HOUR = 6;

const MINUTE_MS = 60_000;
const ASK_AFTER_MS = 30 * MINUTE_MS; // before that, another run may still be sending
const GIVE_UP_AFTER_MS = 180 * MINUTE_MS; // Brevo can't say either, so send again
const NO_NEW_EMAILS_AFTER_MS = 480_000; // the function is stopped after 540 seconds
const FAILURES_IN_A_ROW = 3;

const AUTH_AT_ONCE = 100; // both are the most that is allowed
const BLOCKED_AT_ONCE = 100;
const NOT_FOUND = 5; // Firestore's code for changing a document that is gone

// The day and the hour where the user is.
function localTime(timeZone) {
  const read = (zone) => {
    const now = new Date();
    const day = { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" };
    const hour = { timeZone: zone, hour: "2-digit", hourCycle: "h23" };
    return {
      today: new Intl.DateTimeFormat("en-CA", day).format(now),
      hour: Number(new Intl.DateTimeFormat("en-GB", hour).format(now)) % 24,
    };
  };
  try {
    return read(timeZone || TIMEZONE);
  } catch {
    return read(TIMEZONE);
  }
}

// As long as something is due, the day before counts as the last finished one, so
// that an early email that fails all day is found again tomorrow.
function notFinished(checkedTo, today) {
  const yesterday = addDays(today, -1);
  return checkedTo && checkedTo < yesterday ? checkedTo : yesterday;
}

// Instead of a run, when Brevo gave no pass. A reminder added since the last run may
// have an early email due today, so today can't count as finished.
async function keepTodayOpen({ db, isDirect, log }) {
  const found = await db.collection("users").where("notifyByEmail", "==", true).get();
  for (const user of found.docs.filter(({ id }) => isDirect(id))) {
    try {
      const { checkedTo: before, timezone } = user.data();
      const checkedTo = notFinished(before, localTime(timezone).today);
      if (checkedTo !== before) await user.ref.update({ checkedTo });
    } catch (error) {
      log.error("Could not keep today open", { uid: user.id, status: error?.code });
    }
  }
}

async function sendDirectEmails({ db, auth, brevo, remove, isDirect, startedAt, log }) {
  const outOfTime = () => Date.now() - startedAt > NO_NEW_EMAILS_AFTER_MS;

  function logFailure(uid, error) {
    if (error?.code === NOT_FOUND) log.info("The account is gone", { uid });
    else log.error("Email failed for one user", { uid, status: error?.code ?? error?.name });
  }

  // From Firebase Auth. The user can change the profile, and so could send the emails
  // to somebody else.
  async function findAddresses(users) {
    const addresses = new Map();
    for (let i = 0; i < users.length; i += AUTH_AT_ONCE) {
      const some = users.slice(i, i + AUTH_AT_ONCE).map(({ id }) => ({ uid: id }));
      try {
        for (const { uid, email } of (await auth.getUsers(some)).users) {
          if (email) addresses.set(uid, email);
        }
      } catch (error) {
        log.error("Could not read the addresses", { status: error?.code });
      }
    }
    return addresses;
  }

  // The addresses Brevo refuses to send to, and why. Read in every run, which also
  // shows early that the pass works.
  async function readBlocked() {
    const reasons = new Map();
    try {
      for (let offset = 0; ; offset += BLOCKED_AT_ONCE) {
        const { status, body } = await brevo(
          "GET",
          `/smtp/blockedContacts?limit=${BLOCKED_AT_ONCE}&offset=${offset}`,
        );
        if (status !== 200) {
          log.error("Brevo refused to show its blocked list", { status });
          return { reasons, isComplete: false };
        }
        const contacts = body.contacts ?? [];
        for (const { email, reason } of contacts) {
          reasons.set(email.toLowerCase(), reason?.code ?? "unknown");
        }
        if (contacts.length < BLOCKED_AT_ONCE) return { reasons, isComplete: true };
      }
    } catch {
      log.error("Brevo did not answer", { step: "blocked list" });
      return { reasons, isComplete: false };
    }
  }

  // Can this user be emailed? Keeps the switch in Settings honest.
  async function mayEmail({ id: uid, ref }, profile, address, blocked) {
    const reason = blocked.reasons.get(address.toLowerCase());
    const unsubscribed = Boolean(reason?.startsWith("unsubscribed"));

    // Email was switched off below, and the user has switched it on again.
    if (profile.emailStopped === "unsubscribed" && (unsubscribed || !reason)) {
      // Without the whole list we can't know, so unblock to be sure.
      if (unsubscribed || !blocked.isComplete) {
        const path = `/smtp/blockedContacts/${encodeURIComponent(address)}`;
        const { status } = await brevo("DELETE", path);
        if (status !== 204 && status !== 404) {
          log.error("Brevo did not unblock this user", { uid, status });
          return false;
        }
      }
      await ref.update({ emailStopped: remove });
      return true;
    }
    if (unsubscribed) {
      await ref.update({ notifyByEmail: false, emailStopped: "unsubscribed" });
      log.warn("Unsubscribed, so email is now off", { uid });
      return false;
    }
    if (reason) {
      log.error("Brevo blocks this user", { uid, status: reason });
      return false;
    }
    return true;
  }

  // Did Brevo get the email with this tag? True, false, or null if it can't say.
  let answersQuestions = true;
  async function wasSent(tag) {
    if (!answersQuestions) return null; // each try could take 15 seconds
    try {
      const tags = encodeURIComponent(JSON.stringify([tag]));
      const { status, body } = await brevo(
        "GET",
        `/smtp/statistics/events?days=3&limit=1&tags=${tags}`,
      );
      return status === 200 ? (body?.events ?? []).length > 0 : null;
    } catch {
      answersQuestions = false;
      return null;
    }
  }

  // The old way's record of today, with everything sent today by either way.
  function oldRecord(today, sent, lastNotified) {
    const ids = Object.entries(sent)
      .map(([key, entry]) => ({ ...readKey(key), state: entry?.state }))
      .filter((e) => e.state === "sent" && e.date === today && e.kind === "day")
      .map((e) => e.id);
    if (ids.length === 0) return {};
    const before = lastNotified?.date === today ? (lastNotified.sentIds ?? []) : [];
    return {
      lastNotified: { date: today, sentIds: [...new Set([...before, ...ids])] },
      lastNotifiedDate: remove, // the record from before v1.4.1
    };
  }

  // Finds out what became of claims whose result is unknown. Returns the profile as
  // it is afterwards, or null if this user has to wait for a later run.
  async function settle({ id: uid, ref }, profile, today) {
    const claims = new Map(); // tag -> when
    for (const entry of Object.values(profile.sentEmails ?? {})) {
      if (entry?.state === "sending") claims.set(entry.tag, entry.at);
    }
    let latest = profile;
    let mustWait = false;
    for (const [tag, at] of claims) {
      const age = Date.now() - at;
      if (age < ASK_AFTER_MS) {
        mustWait = true;
        continue;
      }
      const found = await wasSent(tag);
      if (found === null && age < GIVE_UP_AFTER_MS) {
        mustWait = true;
        continue;
      }
      if (found === null) log.warn("Result still unknown, so sending again", { uid });

      let missed = false;
      latest = await db.runTransaction(async (transaction) => {
        missed = false; // Firestore can run this more than once
        const now = (await transaction.get(ref)).data();
        if (!now) return null;
        const sent = { ...now.sentEmails };
        for (const [key, entry] of Object.entries(sent)) {
          if (entry?.state !== "sending" || entry.tag !== tag) continue;
          if (found) {
            sent[key] = { state: "sent", at };
          } else {
            delete sent[key];
            const { date, kind } = readKey(key);
            if (kind === "day" && date < today) missed = true;
          }
        }
        const changes = {
          sentEmails: sent,
          ...(found && oldRecord(today, sent, now.lastNotified)),
        };
        transaction.update(ref, changes);
        return { ...now, ...changes };
      });
      if (missed) log.error("An email was missed: its day is over", { uid });
      if (!latest) return null;
    }
    return mustWait ? null : latest;
  }

  // What is due for one user: { user, address, today, choose, hasToday }, or null.
  async function prepare(user, address, blocked) {
    const saved = user.data();
    if (!(await mayEmail(user, saved, address, blocked))) return null;
    const { today, hour } = localTime(saved.timezone);
    if (!(hour >= SEND_HOUR)) return null;
    const profile = await settle(user, saved, today);
    if (!profile) return null;

    const missed = missedDays(profile.checkedTo, today);
    const found = await user.ref
      .collection("reminders")
      .where("occurrences", "array-contains-any", datesToSearch(today, missed))
      .get();
    const reminders = found.docs.map((doc) => ({ id: doc.id, data: doc.data() }));
    const choose = ({ sentEmails, lastNotified, lastNotifiedDate }) =>
      chooseEmails({
        today,
        missed,
        reminders,
        sent: sentEmails ?? {},
        lastNotified,
        allSentOn: lastNotified ? undefined : lastNotifiedDate,
      });

    const due = choose(profile);
    if (due.length === 0) {
      if (profile.checkedTo !== today) {
        await user.ref.update({
          checkedTo: today,
          sentEmails: withoutOld(profile.sentEmails ?? {}, today),
          ...withoutCopies,
        });
      }
      return null;
    }
    const checkedTo = notFinished(profile.checkedTo, today);
    if (profile.checkedTo !== checkedTo) await user.ref.update({ checkedTo });
    return { user, address, today, choose, hasToday: due.some((e) => e.days === 0) };
  }

  // Copies of the Google account that profiles had before v1.6.1. Nothing reads them.
  const withoutCopies = { email: remove, displayName: remove };

  // The claim: { emails, message }, or null if there is nothing left to send. The
  // email is written first, so one that can't be written leaves no claim behind.
  function claim({ user, today, choose }, tag) {
    return db.runTransaction(async (transaction) => {
      const profile = (await transaction.get(user.ref)).data();
      if (profile?.notifyByEmail !== true) return null;
      const emails = choose(profile);
      if (emails.length === 0) return null;
      const message = buildMessage(
        emails.map(({ reminder, date }) => ({ reminder, date })),
        today,
      );
      const sending = { state: "sending", at: Date.now(), tag };
      transaction.update(user.ref, {
        sentEmails: {
          ...profile.sentEmails,
          ...Object.fromEntries(emails.map(({ key }) => [key, sending])),
        },
        checkedTo: notFinished(profile.checkedTo, today),
      });
      return { emails, message };
    });
  }

  // Writes down the result: sent, or refused, and then the claim is taken back.
  function confirm({ user, today }, emails, tag, wasAccepted) {
    return db.runTransaction(async (transaction) => {
      const profile = (await transaction.get(user.ref)).data();
      if (!profile) return; // the account was deleted in the meantime
      const sent = { ...profile.sentEmails };
      for (const { key } of emails) {
        if (sent[key]?.tag !== tag) continue;
        if (wasAccepted) sent[key] = { state: "sent", at: Date.now() };
        else delete sent[key];
      }
      transaction.update(user.ref, {
        sentEmails: withoutOld(sent, today),
        ...(wasAccepted && {
          checkedTo: today,
          ...oldRecord(today, sent, profile.lastNotified),
          ...withoutCopies,
        }),
      });
    });
  }

  // "sent", "nothing", "unknown", "refused" (only this email) or "stop" (Brevo would
  // refuse the others too: a pass that stopped working, or too many emails).
  async function send(job) {
    const { id: uid } = job.user;
    const tag = randomUUID();
    const claimed = await claim(job, tag);
    if (!claimed) return "nothing";
    const { emails, message } = claimed;

    let status = "no answer";
    try {
      ({ status } = await brevo("POST", "/smtp/email", {
        sender: SENDER,
        to: [{ email: job.address }],
        tags: [tag],
        subject: message.subject,
        textContent: message.text,
        htmlContent: message.html,
      }));
    } catch {
      // Brevo may have the email all the same.
    }
    const wasAccepted = status === 201 || status === 202;
    const wasRefused = status >= 400 && status < 500 && status !== 408;
    if (!wasAccepted && !wasRefused) {
      log.error("Result unknown, a later run will ask Brevo", { uid, status });
      return "unknown";
    }
    if (wasRefused) log.error("Brevo refused the email", { uid, status });
    await confirm(job, emails, tag, wasAccepted);
    if (wasAccepted) return "sent";
    return status === 400 ? "refused" : "stop";
  }

  // -------------------------------------------------------------------------
  // The run
  // -------------------------------------------------------------------------
  const found = await db.collection("users").where("notifyByEmail", "==", true).get();
  const users = found.docs.filter(({ id }) => isDirect(id));
  const addresses = await findAddresses(users);
  const blocked = await readBlocked();

  const jobs = [];
  for (const [i, user] of users.entries()) {
    if (outOfTime()) {
      log.error("Out of time, the rest wait for the next hour", { left: users.length - i });
      break;
    }
    const address = addresses.get(user.id);
    if (!address) {
      log.warn("No address for this user", { uid: user.id });
      continue;
    }
    try {
      const job = await prepare(user, address, blocked);
      if (job) jobs.push(job);
    } catch (error) {
      logFailure(user.id, error);
    }
  }

  // Today's reminders can't wait for tomorrow. Early ones can.
  jobs.sort((a, b) => b.hasToday - a.hasToday);
  let sent = 0;
  let unknownInARow = 0;
  let mustStop = false;
  for (const [i, job] of jobs.entries()) {
    if (mustStop || outOfTime()) {
      log.error("Stopped early, the rest wait for the next hour", { left: jobs.length - i });
      break;
    }
    try {
      const result = await send(job);
      if (result === "sent") {
        sent++;
        unknownInARow = 0;
      }
      if (result === "unknown") unknownInARow++;
      mustStop = result === "stop" || unknownInARow >= FAILURES_IN_A_ROW;
    } catch (error) {
      logFailure(job.user.id, error);
    }
  }
  log.info("Direct email run finished", { users: users.length, sent });
}

module.exports = { keepTodayOpen, sendDirectEmails };
