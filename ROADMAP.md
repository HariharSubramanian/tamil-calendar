# Ninaivootal — Roadmap

நினைவூட்டல்கள் — a Tamil calendar and reminders PWA.

Last updated: 30 December 2026

---

## Release history

| Version | What shipped                                                                                                                                                                                                                                                                         |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| v1.0.0  | Initial release. Gregorian + Tamil Panchangam calendar, reminders (date-of-birth and Tamil star), Firebase Auth and Firestore.                                                                                                                                                       |
| v1.1.0  | Edit and delete reminders. Dedicated reminders list, sorted by next occurrence and split into "upcoming this year" / "earlier this year" with day countdowns. "Today" button and click-a-reminder-to-navigate on the calendar. Hardcoded festival calendar (`festivals.js`) removed. |
| v1.2.0  | Visual redesign. Blue/navy palette derived from the logo icon (sky blue `#3B82C4` primary, deep navy `#1A3A5C` for strong/selected states), replacing the earlier maroon and teal. Loading screens added.                                                                            |
| v1.3.0  | Rename to Ninaivootal. PWA manifest corrections, favicon MIME type fix, temporary in-app rename notice.                                                                                                                                                                              |
| v1.4.0  | **Daily email digest.** Scheduled Cloud Function at 06:00 IST sends one email per user listing the reminders falling that day. Delivered via the Firebase Trigger Email extension over Brevo SMTP.                                                                                   |
| v1.4.1  | **Per-user time zones.** The daily email goes at 06:00 in each user's own time zone, and a reminder added later in the day is still emailed that day.                                                                                                                                |
| v1.4.2  | **Correct reminder dates.** Fixes to star, 29 February and time zone dates, a choice of date when a star comes twice in a month, protection against overwriting saved reminders, and automatic tests for the date rules.                                                             |
| v1.4.3  | **Safer releases.** Every pull request runs `npm test` and a build (`.github/workflows/checks.yml`) and must pass before merging. The Hosting deploy uses a fixed Firebase CLI version. No change to the app itself.                                                                 |
| v1.4.4  | **Offline errors.** Without a connection, the list and calendar no longer look empty, and adding, editing, deleting and the email switch show an error instead of waiting. Trying again never adds a reminder twice.                                                                 |
| v1.5.0  | **Email switch for each reminder.** Each reminder has its own "Email me on the day" switch, on by default. The daily email leaves out the ones that are off, the list marks them, and Settings lists them.                                                                           |
| v1.5.1  | **Tests for the whole app.** Date rules, saving and loading, database rules, the real daily email function and every screen are tested on every pull request, using Firebase emulators. No change to the app itself.                                                                 |
| v1.5.2  | **Calendar fixes.** The calendar names both Tamil months of each month, moves to the new day when left open overnight, and shows no age for a birth year such as "90" saved by an old version.                                                                                       |
| v1.5.3  | **Privacy.** A privacy page in English and Tamil, and "Delete my account" in Settings. New versions reach users the next time they open a page, instead of up to an hour later.                                                                                                      |
| v1.5.4  | **Better look.** One menu on every page, a laptop layout with names on the calendar's dates, a deeper blue, clearer text, bigger buttons, and dates that work with the keyboard. A loading screen instead of a blank page at the start. |
| v1.5.5  | **Better calendar.** The whole month fits on a laptop, with Tamil dates on every date. The chosen day shows its Tamil date and star, and reminders can be added and edited from it. Swiping changes the month. |
| v1.5.6  | **Dark mode.** Automatic, Light or Dark in Settings, for each device, and a choice of effects when the calendar changes month. |
| v1.5.7  | **New home page.** Before signing in: today on a calendar sheet with its Tamil date and star, what the app does in English and Tamil, and clearer messages when signing in fails. |
| v1.6.0  | **Saved wish.** Save a wish with a reminder once, and send it every year by WhatsApp or SMS with a few taps, from your own number. |
| v1.6.1  | **Better and early emails.** A new look, an early email for each reminder, and safer sending: the function sends straight to Brevo, without the Trigger Email extension. |
| v1.6.2  | **Hidden wishes** (not released yet). Saved wishes and phone numbers are locked, so that looking in the database doesn't show them. |

v1.4.0 was released 5 September 2026 and verified end to end on 6 September: the scheduled run fired unattended, wrote to the `mail` collection, and the email arrived.

---

## What comes next

1. **v1.6.2** — hide phone numbers and wishes from the database view (this version)
2. **The privacy page** — say that wishes and numbers are locked, once everyone is on. Its own small pull request
3. **v1.7.0** — hide names and notes
4. **v1.7.1** — tidy-up
5. **v2.0** — Android and iPhone apps

---

## Done between v1.4.1 and v1.4.2

- **Node 20 → 22 runtime bump.** `functions/package.json` `engines.node` now pins `"22"`. Merged as squash commit `c644797` (PR #10, 8 September 2026) and deployed manually with `firebase deploy --only functions:dailyDigest`. `dailyDigest` is confirmed 2nd gen. This clears the 30 October 2026 Node 20 decommission deadline.

---

## Immediate items

Small, mostly non-feature work that should clear before the next release.

~~**Before v1.5.3 is merged: switch on the one-month limit for email copies.**~~ Done on 27 December 2026. The privacy page depends on these settings, so change its text if they change:

- Firestore: TTL policy on `mail`, field `delivery.startTime`, offset 30 days.
- Brevo: logs kept for 1 month, previews never stored.
- Point-in-time recovery: 7 days.
- Backups: daily (kept 7 days) and Sunday (kept 14 days).

**CI deploy for Cloud Functions and Firestore rules.** Not scheduled yet. GitHub Actions currently deploys Hosting only. Functions and Firestore rules are deployed by hand, and `firebase deploy` reads the `functions/` folder on disk rather than the repo, which is how two orphaned functions came to exist (`runDigestNow`, a temporary HTTP trigger, deleted 6 September 2026; `dailyReminderEmails`, now paused — see Optional / whenever). The goal is that **no part of the app requires a manual deploy** — merging to `main` ships Hosting, Functions and Firestore rules.

Setup (all one-time):

- A Google Cloud service account with eight roles — Cloud Functions Admin, Cloud Run Admin, Cloud Build Editor, Artifact Registry Administrator, Cloud Scheduler Admin, Service Account User, Storage Admin, and Firebase Admin — its JSON key added as a GitHub secret. The set is deliberately generous: the minimal set for a Gen 2 functions deploy is undocumented. This is a stronger credential than the existing Hosting one (`firebase-adminsdk-fbsvc`), in a public repo — worth being deliberate about.
- A separate workflow file, `.github/workflows/deploy-functions.yml` — **not** a second job in `deploy.yml` — with a `paths` filter for `functions/**` and `firestore.rules`. Separate so a functions deploy failure can never block the Hosting deploy.

**Scope decided: `--only functions:dailyDigest,firestore:rules`, not `--only functions --force`.** A full `--only functions` aborts with _"Aborting because deletion cannot proceed in non-interactive mode"_ while the paused `dailyReminderEmails` orphan still exists, and GitHub Actions is always non-interactive. Tradeoff of naming a single function: a scoped deploy only touches the function it names, so any future second function must be added to the workflow by hand, and the repo is not a full source of truth for the deployed function set until the orphan is deleted.

The Node 20 → 22 bump and the v1.4.1 digest change have both shipped manually, so the first automated run will happen against a codebase already known to deploy cleanly. See `functions/README.md`.

**Known bug: flying west.** Fixed in v1.6.1 for everybody on the new way of sending. The old way still has it: only the latest day's emails are remembered, so after flying west, a day that comes round again is emailed twice. Rare. Its test, marked as a known bug (`todo`) in `tests/integration/dailyEmail.test.js`, goes when the old way is removed.

**User profile backfill** — any user without `notifyByEmail` set needs to open the app once for their profile document to be written.

**Test data cleanup** — leftover test reminders ("Digest test", "Dummy Test", "sample test") in the reminders subcollections. A dead v1.0-era `birthdays` subcollection also remains in Firestore; "Delete my account" removes it for users who delete theirs.

---

## Before going public

From the security review of 7 September 2026. These four had to be fixed before public sign-up is enabled. Stated as _what_ to fix, not how to exploit — this repository is public.

- ~~**Digest recipient comes from a client-writable source.**~~ `dailyDigest` now reads the destination email from Firebase Auth (`admin.auth().getUser(uid)`) instead of the client-writable `users/{uid}.email` field.
- ~~**Reminder text is not escaped in the email HTML.**~~ `label`, `tamilMonth`/`tamilStar`, and `alertMessage` are now HTML-escaped before reaching the digest's message body; the subject line also strips CR/LF to close the related SMTP header-injection path.
- ~~**Stale `festivals` rule in `firestore.rules`.**~~ Deleted — the app hasn't read that collection since `festivals.js` was removed in v1.1.0.
- ~~**`mail` collection has no explicit rule.**~~ `firestore.rules` now has an explicit `allow read, write: if false` for `mail`, on the record rather than relying on the implicit default-deny.

**Fixed and deployed.** Both the Firestore rules and `dailyDigest` are live. The same PR also makes the digest treat every reminder name as text and isolates each user's processing, so one user's malformed data can't stop the run for everyone else.

The review also confirmed two things are already correct: no secrets are committed anywhere in the repository, and cross-user data isolation in `firestore.rules` is sound — a signed-in user cannot read or write another user's documents.

Still to do before public sign-up:

- **Security limits.** Review and set suitable limits.
- **Accessibility.** Partly done in v1.5.4: contrast, tap sizes, form labels and the keyboard are fixed and tested. Still to do: try the app with a real screen reader.
- ~~**Privacy.** Review how personal data is handled and explained to users.~~ Done in v1.5.3: a privacy page and "Delete my account".

---

## v1.4.1 — timezone fix, email polish

Closes gaps in what v1.4.0 shipped.

**Per-user timezone and same-day reminders.** (Shipped — `functions/index.js`, deployed and live on the `0 * * * *` schedule.) The digest ran at a fixed 06:00 IST and ignored the `timezone` already stored on each profile, and a reminder added after the morning send waited until the next day. The scheduled function now runs hourly, resolves "today" and "06:00" in each user's own zone (IST fallback), and records which reminder IDs it has mailed each day so a later run sends only what is new. See `functions/README.md`.

**Email polish.** Add a greeting and a link back to the app. Suppress the auto-generated `alertMessage` when it merely repeats the label.

---

## v1.5.4 — better look

One app with two layouts, chosen by the width of the window (`src/index.css`): one column below 900px, and the laptop layout from 900px. The menu, the page and the buttons are shared parts: `Layout.jsx`, `Page.jsx` and `Button.jsx` in `src/components`.

---

## v1.5.5 — better calendar

The month fits on a laptop without scrolling, every date has its Tamil date, and reminders are added and edited from the chosen day. How it works is in the README, under "Phone and laptop layouts" and "Tamil dates".

---

## v1.5.6 — dark mode

Light and dark colours, chosen for each device, and an effect when the calendar changes month. How it works is in the README, under "Light and dark" and "When the month changes". Emails, and the opening screen of the installed app, are always light.

---

## v1.5.7 — new home page

Replaces the sign-in page. How it works is in the README, under "The home page".

---

## v1.6.0 — saved wish

Save a wish with a reminder, and send it with a **Send wish** button by WhatsApp or SMS. How it works is in the README, under "Saved wishes".

---

## v1.6.1 — better emails, early emails and safer sending

The email has a new look, each reminder can have an early email, and the function sends straight to Brevo. How it works, and the release steps, are in `functions/README.md`. The old way, through the Trigger Email extension, stays until everybody has been moved over. That must be done by the end of February 2027: Firebase Extensions shuts down on 31 March 2027.

---

## v1.6.2 — hide phone numbers and wishes

Saved wishes and their numbers are locked with a key of each user, which the function `getMyKey` makes from one master key. The daily job `hideSavedWishes` hides the wishes saved before. How it works, the release steps and the way back are in `functions/README.md`, under "Hidden wishes".

Once everyone is on, the privacy page has to say so. That is not part of this version.

---

## v1.7.0 — hide names and notes

The same for names and notes. Details still to be decided.

---

## v1.7.1 — tidy-up

Details still to be decided. See Technical debt below.

**Remove the old way of sending emails**, once everybody has been on the new one for a while: see "Removing the extension" in `functions/README.md`.

**10 future dates.** Save 10 future dates with each reminder instead of 5.

---

## v2.0 — Android and iPhone app

Both released together. Details still to be decided.

---

## v2.0 or later — phone notifications via FCM

The original headline goal: make this a real reminder app rather than an email one. Email was built first as the easier path with universal reach, avoiding the iOS requirement that a PWA be installed before it can receive push. The notes below were written for the website; revisit them once the phone app is planned.

Four pieces were needed. Two are now done:

- ~~A scheduled Cloud Function~~ — exists as `dailyDigest`.
- ~~Reminder-due logic~~ — solved by the `occurrences` array.
- **FCM delivery** — still to build.
- **Notification permission and per-device tokens** stored in Firestore — still to build.

**A service worker does not exist and is required.** This is the main structural gap. The unused messaging code was removed in v1.5.4, so this starts from nothing.

---

## Later — dynamic festival calendar

The largest known deferred feature. `festivals.js` was deleted in an earlier release with an explicit plan to rebuild it properly rather than maintain a hardcoded list.

Two approaches, not yet chosen:

- **A holiday API** (Calendarific, Abstract) — broad coverage, quick to integrate, but shallow on Tamil-specific observances.
- **Computed via `panchangam-js`** — better Tamil accuracy and no external dependency, but substantially more work.

Early tester feedback tied to this: festival names shown bilingually (Tamil + English together), and festival data held in Firestore rather than hardcoded. Both were made moot by the deletion and fold back in here.

---

## Outstanding tester feedback

Gathered around the v1.0 launch. The v1.2 recolor addressed the contrast and look-and-feel asks. These two were never shipped and appear to have been dropped rather than decided against:

- **Square date cells** on the calendar grid, instead of dots.
- **Read-aloud (text-to-speech)** — a real accessibility request worth revisiting.

Design caution recorded at the time: any recolor must keep functional elements visually distinct — a reminder marker versus a selected day — rather than blending everything into one blue family.

---

## Technical debt

From the HAR performance analysis of 5 September 2026. The app is healthy; perceived slowness on one machine was the laptop plus DevTools, not the code. These are real findings regardless:

**Cache headers.** Fixed. `/assets/**` is kept for a year (PR #4), and since v1.5.3 everything else is `no-cache`, so a new version arrives the next time a page is opened.

**No code splitting.** A single 829 KB bundle (224 KB brotli). Every route waits for the whole thing, including `panchangam-js`.

**Blank screen on load.** Mostly fixed in v1.5.4: `LoadingScreen` is shown until `onAuthStateChanged` resolves. The page is still blank while the bundle itself downloads (see code splitting above).

**Firestore long-polling.** A Listen/channel request every ~1.5 s indefinitely, each returning 11 bytes. Background chatter and phone battery cost.

**Dead FCM code.** Fixed. Removed in v1.5.4.

**Minor waste.** `icon-192.png` fetched 3–4 times; the Tamil font fetched twice.

---

## Optional / whenever

No deadline; do them if and when convenient.

**Delete `dailyReminderEmails`** — an orphaned scheduled function from July with no source in the repo. Once v1.4 Phase 1 added the fields it queries, it began running in the same 06:00 slot as `dailyDigest`, queuing a second email per reminder. **Paused 6 September 2026 and left paused for now.** Its source is preserved outside the repo. Deleting it is the one thing that would let the CI functions deploy widen from `--only functions:dailyDigest` to the whole `functions/` folder (see Immediate items), but until then the pause is enough.

---

## Unbuilt ideas

Floated but never chosen. Recorded so they aren't lost:

- Sharing or exporting reminders
- Reminder categories or tags
- A full-year-at-a-glance view
- ~~Multiple alert lead times ("remind me 3 days before")~~ — one early email for each reminder, in v1.6.1
- A wish button in the morning email

---

## Parked until going public

- **Own domain and domain-based email** for Brevo. Fixes the `@brevosend.com` sender rewrite and improves deliverability.
- **Rename the hosting URL** from `tamil-calendar-b4044.web.app`.

---

## Working practices

Conventions this project follows, recorded because they were arrived at the hard way.

**One step at a time, with a verification checkpoint before moving on.** Confirm each change works before starting the next.

**Manual, file-by-file builds.** Agents running ahead unsupervised caused a rollback during v1.4. Scope them to "diagnose only, change nothing, do not commit" unless the task is genuinely low-risk, such as documentation.

**Full file replacements** over diff-style patches. Edit in VS Code, not via PowerShell redirection.

**Release flow:** feature branch → `gh pr create --fill` → review the diff → `gh pr merge --squash`. **Verify branch deletion manually** with `git ls-remote --heads origin` — `--delete-branch` has silently failed more than once.

**Note that squash merges discard intermediate commits.** Code added and removed within a single branch never reaches `main`'s history. This is how `runDigestNow` came to have no source anywhere in the repo.

**Before concluding anything is broken after adding a new import:** clear Vite's cache, restart, hard-refresh.

```powershell
Remove-Item -Recurse -Force node_modules\.vite
npm run dev
# then Ctrl+Shift+R in the browser
```

HMR can leave the browser running the old module — the code is on disk, committed and correct, but never executes. This cost hours during v1.4.

**Never delete Firestore documents casually.** The Console's "Delete document" **cascades into subcollections**; the SDK's `deleteDoc` does not. Confusing the two caused permanent loss of 10+ reminders on 4 September 2026, with no backup. PITR is now enabled with a 7-day window. Prefer testing first-write code paths with a second account over deleting anything.

**Branch protection.** Ruleset `protect-main` is active: restricts deletions, blocks force pushes, requires a PR. Required approvals must stay at **0** and the Code Owners rule must stay **off** while working solo — GitHub forbids self-approval, which would lock the repository. New collaborators should get Triage, not Write.
