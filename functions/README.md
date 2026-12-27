# Cloud Functions — daily reminder digest

One scheduled function, `dailyDigest`, in [`index.js`](index.js). It emails each
opted-in user a single summary of the reminders that fall on the current day.

- **Runtime:** Node 22 (`package.json` → `engines.node`), `firebase-functions` v2
- **Region:** `asia-south1`
- **Schedule:** `0 * * * *` — top of every hour. Each user is mailed on the
  first run at or after 06:00 **in their own stored timezone**; see below.
- **Trigger type:** `onSchedule` (2nd gen) — a Cloud Scheduler job invokes the
  function over HTTP (`https://asia-south1-<project>.cloudfunctions.net/dailyDigest`)

---

## How a run works

The function runs every hour. `sendDigests()`:

1. **Query users** where `notifyByEmail == true`.
2. **For each user**, in a plain loop:
   - look up the user's email in **Firebase Auth** (not the profile's
     client-writable `email` field); skip if the Auth record is missing or
     has no email;
   - **resolve "today" and the current hour in that user's `timezone`**
     (`users/{uid}.timezone`), using `Intl.DateTimeFormat` with `en-CA` for the
     date and `en-GB` + `hourCycle: "h23"` for the hour. A missing or
     unparseable zone falls back to `Asia/Kolkata`;
   - **skip if it is not yet 06:00** where that user is — a later hourly run
     picks them up;
   - query that user's `reminders` subcollection for
     `occurrences array-contains <their-today>`;
   - skip if none match;
   - work out which of today's reminder IDs have **not** already been mailed
     today (the `lastNotified` guard, below), leaving out any with
     `emailMe: false` ([`emailFilter.js`](emailFilter.js), below);
   - skip if none are left;
   - build one plain-text + HTML message from the new reminders only and
     `add()` it to the top-level `mail` collection;
   - **only then** `update({ lastNotified: { date, sentIds } })`.

Each user is processed inside its own try/catch — one user's bad data or
failed read is logged and skipped, and never stops the rest of the run.

At most one email per user per hour, covering whatever is new since the last
send that day. In the common case that is a single morning digest. The subject
is the single label if there's one reminder in that email, otherwise a count.

### Email off for one reminder

Each reminder can have email switched off (`emailMe: false`). A missing field means
on, because reminders saved before v1.5.0 don't have it. That is why the check is in
code and not in the Firestore query: a query on `emailMe` would leave those out.

A reminder with email off is never added to `sentIds`, so if the user switches it
back on later the same day, the next hourly run emails it. If every reminder due
today is off, no email is sent and nothing is written.

The filter has no Firebase code, so `npm test` in the main folder checks it
(`tests/emailFilter.test.js`). `npm run test:integration` runs the whole function
against local emulators, at chosen times and in different time zones
(`tests/integration/dailyEmail.test.js`). It sends no email.

### Why a per-user loop instead of a collection-group query

A single `collectionGroup("reminders").where("occurrences", "array-contains", …)`
would need a composite/collection-group index defined in
`firestore.indexes.json`. Looping per user keeps every query a simple
single-field one, so **`firestore.indexes.json` stays empty** and there is no
index to deploy or keep in sync. User counts are small; this is not a
performance concern at current scale.

Since v1.4.1 the function runs hourly rather than once a day, and past 06:00
local it runs the `reminders` query for every opted-in user each hour (the old
code stopped at the `lastNotifiedDate` check before querying). That is roughly
`users × waking-hours` small single-field reads per day — negligible for a
handful of users, but if the user base grows this is the first thing to guard
(e.g. skip the query when `lastNotified.date` is today and nothing on the
profile signals a new reminder).

### The `lastNotified` guard

Scheduled functions can retry, the function now runs 24×/day, and a duplicate
email is the most visible possible failure. Each user's `users/{uid}` document
carries:

```
lastNotified: { date: "2026-09-07", sentIds: ["<reminderId>", …] }
```

`date` is the user's local ISO day; `sentIds` are the reminder IDs already
mailed that day. A run mails only today's reminders whose IDs are **not** in
`sentIds`, then writes back the union. This is what lets a reminder added at
14:00 still go out that afternoon without re-sending the ones from the morning.

The write happens **after** the `mail` document is created, so a failure between
the two retries cleanly on the next hourly run rather than being silently marked
done.

**Legacy shape.** Before v1.4.1 this was a bare string `lastNotifiedDate` under
an all-or-nothing scheme. The function still reads it: if it equals the user's
today, every reminder due today is treated as already sent. The first successful
send after v1.4.1 replaces it with the map above and deletes the string
(`FieldValue.delete()`).

### Handoff to email delivery

Nothing here talks to SMTP. The function only writes
`{ to: [authEmail], message: { subject, text, html } }` to `mail/{id}`, where
`authEmail` comes from Firebase Auth. Reminder text is HTML-escaped before it
reaches the body, and line breaks are stripped from the subject. The Firebase
**Trigger Email** extension watches that collection and sends via Brevo SMTP.
Sender-domain and deliverability work is tracked in [`../ROADMAP.md`](../ROADMAP.md).

### Tamil dates are never computed here

Occurrence dates are computed in the browser (`src/utils/buildOccurrences.js` →
`reminderDates.js` → `starDate.js`, using `@ishubhamx/panchangam-js`) and
persisted on each reminder. The function only does string matching on the
`occurrences` array, which keeps it free of Panchangam logic.

### Per-user timezone (resolved in v1.4.1)

`users/{uid}.timezone` — collected by the client since v1.4 Phase 1 — is now
read on every run: the function runs hourly and only mails a user once their own
local clock has passed 06:00. Users with a missing or unparseable zone fall back
to `Asia/Kolkata`.

Because the schedule is a plain `0 * * * *`, delivery can land up to roughly an
hour late, and a little more for zones on a sub-hour offset (India itself is
UTC+5:30). Acceptable for a daily digest; a per-zone schedule would tighten it
but needs one Cloud Scheduler job per zone.

---

## Deployment model

**GitHub Actions never deploys functions.** The workflow in
`.github/workflows/deploy.yml` deploys Firebase Hosting only and does not look at
`functions/`.

Functions are deployed **manually**:

```bash
cd functions
npm run deploy          # firebase deploy --only functions
```

`firebase deploy` reads the `functions/` folder **on disk**, not git. Uncommitted
or since-deleted code can be live and stay live, and the deployed set only
changes when someone runs the command.

In practice, deploy scoped to the one function —
`firebase deploy --only functions:dailyDigest` — as the Node 22 bump was. The
bare `--only functions` from `npm run deploy` still works from an interactive
terminal (it prompts before pruning the `dailyReminderEmails` orphan), but it
aborts outright anywhere non-interactive.

### Orphaned functions (no source in this repo)

- **`runDigestNow`** — a temporary HTTP trigger used to test the digest on
  demand. Added and removed within a single feature branch, so the squash-merge
  left no trace in `main`'s history. It was public and unauthenticated while it
  existed. **Deleted 6 September 2026.**
- **`dailyReminderEmails`** — a scheduled function deployed 7 July 2026 from an
  uncommitted working tree. It sat dormant because it queried fields that did not
  exist until v1.4 Phase 1; once those fields shipped it began running in the
  same 06:00 slot as `dailyDigest`, queuing a second email per reminder.
  **Paused 6 September 2026 and left paused for now** — deletion is optional and
  unscheduled (see `../ROADMAP.md` → Optional / whenever). While it exists, the
  CI deploy has to stay scoped to `dailyDigest`. Its source is kept outside the
  repo.

### Planned fix

A CI job in its own workflow file, `.github/workflows/deploy-functions.yml` —
**not** a second job in `deploy.yml`, so a functions deploy failure can never
block the Hosting deploy — with a `paths` filter for `functions/**` and
`firestore.rules`, deploying from `main`. **Scope decided:
`--only functions:dailyDigest,firestore:rules`**, not
`--only functions --force`. A full `--only functions` aborts with _"Aborting
because deletion cannot proceed in non-interactive mode"_ while the paused
`dailyReminderEmails` orphan still exists, and GitHub Actions is always
non-interactive.

Naming a single function has a tradeoff: a scoped deploy only touches the
function it names, so any future second function must be added to the workflow by
hand, and this repo is not a full source of truth for the deployed function set
until the orphan is deleted. Full roadmap context in
[`../ROADMAP.md`](../ROADMAP.md).

---

## Maintenance

### Node runtime

`engines.node` pins `"22"` — bumped from `"20"` in PR #10 (squash commit
`c644797`, 8 September 2026) and deployed with
`firebase deploy --only functions:dailyDigest`. This landed ahead of the
30 October 2026 decommission of Node 20 for Cloud Functions. The value must be an
exact major version string — a range such as `">=22"` is rejected.

### Local development

```bash
npm run serve     # firebase emulators:start --only functions
npm run shell      # firebase functions:shell
npm run logs       # firebase functions:log
```
