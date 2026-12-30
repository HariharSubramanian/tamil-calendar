# நினைவூட்டல்கள் — Ninaivootal

A Tamil calendar and reminders PWA. It keeps birthdays, anniversaries, and
**Tamil star (nakshatram) birthdays** — recalculating the Gregorian date of each
star birthday every year — and sends a single morning email with whatever
falls that day, and with the early reminders the user chose. Built for personal and family use.

- **Live:** https://tamil-calendar-b4044.web.app
- **Roadmap:** [ROADMAP.md](ROADMAP.md)
- **Changelog:** [CHANGELOG.md](CHANGELOG.md)
- **Cloud Functions:** [functions/README.md](functions/README.md)

---

## What it does

- **Date-of-birth and anniversary reminders** — store a day/month (year optional);
  the app shows the age or the number of years each time it comes round.
  29 February birthdays are shown and emailed only in leap years.
- **Tamil star birthdays** — enter a Tamil month and star; the Gregorian date is
  computed from Panchangam data (Sankranti boundaries + the nakshatra at Chennai
  sunrise) and recalculated for each year. The rules:
  - The star at Chennai sunrise decides the day. If it is there two mornings
    running, only the first counts, even across the end of a Tamil month.
  - If the star never reaches a sunrise that month, the day it begins is used.
  - If the star comes twice in the month, the user picks the first date, the
    second or both. The default is the second.
  - If the Sun changes sign after sunset, the Tamil month starts the next day.
- **Reminders-only calendar** — month grid marking days that have a reminder, with
  both Tamil months of the month shown. The chosen day shows its Tamil month, day and star
  at sunrise, and its reminders can be edited or added to from there. Swiping sideways on
  the month changes it. Phones show the next reminder above the month; laptops show the
  whole month without scrolling, with names and Tamil dates on the dates, and the chosen
  day and the next three reminders beside it.
- **Reminders list** — split into "Upcoming this year" and "Next year or
  later", each with an "in N days" countdown; tap a reminder to jump the calendar to that date.
- **Saved wish** — a wish saved with a reminder is sent every year with a few taps, by
  WhatsApp or SMS, from the user's own number. The app never sends anything by itself. The
  wish and the number can be stored locked. See [Saved wishes](#saved-wishes).
- **Daily email** — one email at 06:00 in each user's own time zone, with that day's
  reminders. A reminder can also have an early email, from 1 day to 1 month before. Email
  can be switched off for one reminder on its form, or for the whole account in Settings. See [functions/README.md](functions/README.md).
- **Dark mode** — Automatic, Light or Dark in Settings, remembered on each device.
- **Installable PWA** — manifest + icons; runs standalone on a phone home screen.
- **Home page** — before signing in: today on a calendar sheet, with its Tamil date and star, and
  what the app does, in English and Tamil. **Google sign-in** is the only way in.
- **Privacy** — a page in English and Tamil says what is saved and who can see it, and
  "Delete my account" in Settings deletes everything. See [Deleting an account](#deleting-an-account).

---

## Stack

| Area       | Choice                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------- |
| UI         | React 19, React Router 7 (`BrowserRouter`)                                                   |
| Build      | Vite 8, `@vitejs/plugin-react`                                                               |
| Styling    | Tailwind CSS 4, layout and colours in `src/index.css`, inline styles with names from `src/theme/colors.js` |
| Icons      | `lucide-react`                                                                               |
| Panchangam | `@ishubhamx/panchangam-js` (Sankranti + sunrise nakshatra, anchored to Chennai)              |
| Backend    | Firebase — Auth (Google), Cloud Firestore, Hosting, Cloud Functions (v2)                     |
| Email      | Brevo. The function sends straight to it (new way), or through the Firebase **Trigger Email** extension (old way); see [functions/README.md](functions/README.md) |
| Lint       | ESLint 10 (flat config); `dist/` and `functions/` are ignored                                |

See [Tests](#tests) for how the app is tested.

---

## Local setup

Requires Node 22+ and npm. The Firebase CLI no longer runs on Node 20.

```bash
npm ci
```

### Firebase environment variables

Firebase web config is read from `import.meta.env` at build time
(`src/firebase/config.js`). `.env` and `.env.*` are **gitignored**, so every
machine needs its own `.env` file in the repo root. The build fails silently
(blank app, auth errors) if any are missing.

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Values come from the Firebase console (Project settings → General → _Your apps_ →
SDK setup and configuration). These six are also stored as GitHub Actions secrets
of the same names, used by the deploy workflow.

### Commands

```bash
npm run dev       # Vite dev server
npm run build     # production build into dist/
npm run preview   # serve the built dist/ locally
npm run lint      # ESLint over the app (not functions/)
npm test          # quick tests, a few seconds; see Tests for the others
npm run try       # the app with sample reminders, without live data; see below
```

If a newly added import doesn't take effect, clear Vite's cache and hard-reload —
HMR can keep running the old module:

```powershell
Remove-Item -Recurse -Force node_modules\.vite
npm run dev
# then Ctrl+Shift+R in the browser
```

### Trying the app without live data

`npm run dev` uses the real `.env`, so it shows live data. To press every button safely:

```bash
npm run try
```

It starts the Firebase emulators and the test build of the app, and opens
http://127.0.0.1:4173 already signed in as a sample user. The first start can take a minute.
The sample reminders are counted from today: wishes for tomorrow, today and 2 days ago, a
birthday next month and a star birthday. Their only phone number belongs to nobody.

- Press Ctrl+C in the same window to stop. Every change is then gone, and no emulator is left
  running. In the Command Prompt, answer `Y` if Windows asks to terminate the batch job.
- It needs the same programs as the emulator tests (see [Tests](#tests)). It can't run at the
  same time as them, because both use the same ports.
- It never reads `.env`, and stops if the project or the emulators are anything but the test
  ones. The code is in `tests/try`; `tests/integration/liveBuild.test.js` checks that the live
  build has none of it.

---

## Tests

| Command                    | What it tests                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `npm test`                 | date and email rules, the lock of hidden wishes, and where colours are written; quick, needs nothing else |
| `npm run test:integration` | saving and loading, `firestore.rules`, the real functions (daily email, hidden wishes), the live build |
| `npm run test:screens`     | every screen in Chromium, at phone and computer sizes, offline and online (Playwright)     |
| `npm run test:all`         | everything above                                                                           |

The last three start the Firebase emulators by themselves. They need Node 22.15
or newer, Java 25 or newer, and this once:

```bash
npm ci --prefix functions
npx playwright install chromium
```

**They can't touch live data.** They use a made-up project, `demo-ninaivootal`, and stop
if the project or the emulator addresses are anything else (`tests/support/onlyEmulators.js`).
The screen tests also block the internet; the real Noto Sans Tamil font comes from
`tests/screens/font` (with its licence), because it is wider than the fallback font. Only `src/firebase/config.js` and
`src/firebase/confirmWithGoogle.js` are swapped for test versions, and only in the test build; `tests/integration/liveBuild.test.js` checks that
the live build contains none of it.

The new way of sending emails is tested with a fake Brevo on this computer
(`tests/support/fakeBrevo.js`). In an emulator, the function refuses to use the real one.

The function `getMyKey` is not in the emulators. The screen tests answer it themselves, with
a made-up key from the real `functions/wishKeys.js` (`tests/support/wishKeys.js`), and so does
`npm run try`, on this computer.

To test the "Sign in with Google" button, `tests/screens/fakeGoogle.js` stands in for Google's
script and window. The page and Firebase's own code are the real ones, so the errors are too.

A failed screen test leaves a screenshot in `test-results/`. On GitHub it is saved with the
check as `failed-screen-tests`.

**Known bugs** have tests too, marked `todo`, so they don't block a pull request. They are
listed in [ROADMAP.md](ROADMAP.md). When you fix one, remove the mark.

---

## Routes

All app routes are defined in `src/main.jsx`. Everything except `/` and `/privacy` is behind a
`PrivateRoute` that redirects to `/` when signed out.

| Path              | Page            | Notes                                                                                |
| ----------------- | --------------- | ------------------------------------------------------------------------------------ |
| `/`               | `LoginPage`     | The home page, with Google sign-in. Redirects to `/calendar` when already signed in. |
| `/calendar`       | `CalendarPage`  | Reminders-only month calendar.                                                       |
| `/reminders/add`  | `AddReminder`   | Add a reminder. `?edit=<id>` reuses the same form to edit. Opened from a day of the calendar, it returns to that day. |
| `/reminders/list` | `RemindersList` | All reminders, sorted by next occurrence.                                            |
| `/reminders/wish/:id` | `SendWish`  | Opens WhatsApp or SMS with a saved wish typed. `?for=<date>` is the date of the birthday. |
| `/settings`       | `Settings`      | Appearance and month effect (this device only), main email switch, reminders with email off, "Sign out" and "Delete my account". |
| `/privacy`        | `Privacy`       | What is saved and who can see it, in English and Tamil. Opens without signing in.    |
| `*`               | —               | Redirects to `/`.                                                                    |

### Phone and laptop layouts

There is one app and one set of pages. `src/index.css` decides the layout, by the
width of the window: one column below 900px (up to 640px wide), and the laptop layout from
900px (up to 1180px wide; the form, Settings and Privacy stay at 640px).

- `src/components/Layout.jsx` puts the menu around every page of a signed-in user. It is
  fixed at the bottom below 900px, and hidden there while the form is open.
- `src/components/Page.jsx` is the middle of a page, and `Button.jsx` every ordinary button.
- "Coming up" on the calendar is the one part with different contents on phones and
  laptops, so it uses `src/hooks/useIsLaptop.js`.
- On laptops, the height of the calendar's rows comes from the height of the window (60 to
  104px), so six weeks fit. Each date box then measures itself (container queries): from
  85x62px it shows words, from 85x75px two names, and below that a dot. If you change the
  space above or below the month, change the `220px` in `src/index.css` too.
- `tests/screens/bothModes.spec.js` checks every screen in light and dark at six widths:
  nothing cut off, text contrast of 4.5:1, form borders and switches of 3:1, and everything
  you can tap at least 44px high. The screens are listed in `everyScreen.js`.
- The width is asked in the same words in `src/index.css` and `useIsLaptop.js`, so that a
  very old browser, which doesn't understand them, gets the phone layout from both.

### The home page

`src/pages/LoginPage.jsx` is the page before signing in, and `src/components/TodaySheet.jsx`
the calendar sheet on it. Its sizes are in `src/index.css`, under "The home page", with
extra steps that no other page has: short phones (up to 700px high), upright tablets, and
small laptops (900 to 1099px).

- The whole "Sign in with Google" button must show without scrolling, also on 320x568, and
  with the longest star names. `tests/screens/home.spec.js` checks this.
- The sheet uses `useToday` and `src/utils/tamilDay.js`, the same as the calendar. If the
  Tamil date can't be worked out, those lines are left out.
- The sheet is tilted, so it has 10px of room at its sides.

### Light and dark

- The values of all colours are at the top of `src/index.css`, light and then dark.
  `src/theme/colors.js` gives each one a name for one job. Never write a colour anywhere
  else: `tests/colours.test.js` fails. Only the Google "G" and the dark layer behind the
  delete dialog are exceptions.
- The small script in `index.html` sets `data-mode`, `color-scheme` and `theme-color` before
  the first paint. `src/theme/appearance.js` calls the same script when the choice or the
  device changes. The page colour of dark mode is in both `index.html` and `src/index.css`.
- The choice is in `localStorage` (`ninaivootal-appearance`), never in Firestore. So is the
  month effect (`ninaivootal-month-effect`). See `src/utils/deviceChoice.js`.

### When the month changes

`src/utils/monthEffects.js` is a table of the effects, and `src/hooks/useMonthEffect.js` runs
them: it puts a copy of the old dates over or under the new ones, moves them, and removes
the copy. To add an effect, add a row to the table.

The Today button (`TodayButton.jsx`) uses the same effect, with one page for each month on the
way and at most four, each starting 90ms after the one before. The pages in between are the
months just before today's, made by the hook with numbers only. When the last page has
stopped, the hook draws a ring around today's date. In today's own month there is only the
ring. A new day that starts by itself, and a date opened from "Coming up" or the list,
have neither.

The screen tests ask for less motion, so that the copy can't confuse them; only
`monthEffect.spec.js`, `todayButton.spec.js` and `todayPages.spec.js` in `tests/screens`
switch it on.

### Saved wishes

- `src/utils/wishDates.js` decides when a wish is shown: from the day before the date until 3
  days after it. "Wishes to send" (`WishBox.jsx`) on the calendar and the Reminders page, and
  the page that sends it (`SendWish.jsx`), all use it.
- `src/utils/phoneNumber.js` reads a typed number, and `src/utils/wishLinks.js` makes the links
  and knows whether the device can send an SMS (by the kind of device, not the window's width).
- Opening WhatsApp never marks a wish as sent. "Yes, I’ve sent it" does, for one date only.
- A wish changed on the send page is kept in `sessionStorage` (`wishDraft.js`), for this year
  only, until it is marked as sent, switched off, or the user signs out.
- **The number and the wish never go into our own addresses, console logs or emails.** When a
  save fails, Firestore's own warning would write the whole reminder in the console, so
  `src/firebase/reminders.js` lets Firestore log errors only. Don't raise that level.

**Hidden wishes.** A wish is saved in one of two fields: `wish`, which is readable, or
`wishHidden`, which is locked. The setting of the functions decides which one for each user;
see "Hidden wishes" in [functions/README.md](functions/README.md).

- `src/utils/savedWish.js` says whether a reminder has a wish. The calendar and the Reminders
  page need no more than that, so they never ask for a key. If both fields hold a wish, the
  readable one counts: only a page left open since before v1.6.2 can cause that.
- `src/utils/wishLock.js` locks and opens a wish with AES-GCM. `functions/wishLock.js` is a
  copy, because the functions can't use files outside their folder. A test compares them.
- `src/firebase/wishKey.js` asks the function `getMyKey` for the user's key and keeps it in
  memory only. A kept key only opens wishes; every save of a wish asks again.
- **Every save that changes a wish writes both fields**, and a save that doesn't change it
  names neither. An update keeps the fields it doesn't name, so a forgotten one would bring an
  old wish back.
- A wish is never saved readable because the key is missing. The save fails, with a message.
- A wish is tied to its user and its reminder: copied to another place, it doesn't open.

### Tamil dates

`tamilDateOf` and `starOfDay` in `src/utils/starDate.js` give the Tamil date and star of a
day, from the same month starts and sunrise star as the star birthdays, so they always
agree. `src/utils/tamilDay.js` turns them into Tamil words. `src/utils/tamilDate.js` is an approximate table, used only for the two month names
above the calendar.

> `src/App.jsx` / `src/App.css` and `src/assets/*.svg` are leftovers from the
> Vite starter and are not imported anywhere.

---

## Firestore data model

Rules (`firestore.rules`) allow a signed-in user to read/write only their own
`users/{uid}/**` subtree. The digest function uses the Admin SDK, which bypasses
rules.

### `users/{uid}` — profile

Created on first sign-in and refreshed on every load by
`src/firebase/userProfile.js`.

| Field                    | Written by      | Notes                                                                                                                                                                          |
| ------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `notifyByEmail`          | client          | account-level digest switch; defaults `true`; a returning user's choice is never overwritten                                                                                   |
| `timezone`               | client          | detected IANA zone, refreshed each load. The digest uses it to resolve "today" and the 06:00 send hour, falling back to `Asia/Kolkata` (see [functions/README.md](functions/README.md)). |
| `lastNotified`           | digest function | `{ date, sentIds }` — the reminder IDs already mailed on the user's local today. The legacy `lastNotifiedDate` string is read once, then deleted                               |
| `sentEmails`             | digest function | new way only: which emails were sent, or are being sent. Dates, reminder IDs, the kind, a time and a random tag; never a name or an address. Entries go 45 days after the reminder's date |
| `checkedTo`              | digest function | new way only: the last day whose emails are finished, e.g. `"2027-01-15"`. Finds early emails that were missed                                                                  |
| `emailStopped`           | digest function | new way only: `"unsubscribed"` after the user pressed "Unsubscribe" in an email. Removed when they switch email on again                                                       |
| `createdAt`, `updatedAt` | client          | server timestamps                                                                                                                                                              |

Profiles saved before v1.6.1 also have `email` and `displayName`. Nothing reads them, and
they are removed at the user's next visit, or by the function on the new way. The address
always comes from Firebase Auth.

### `users/{uid}/reminders/{id}`

Stores the **definition**, not a fixed date, so it recurs yearly forever.

| Field                     | Applies to | Notes                                                                                                                                     |
| ------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                    | all        | `"dob"` or `"tamil"`                                                                                                                      |
| `label`                   | all        | name shown in lists and the email                                                                                                         |
| `alertMessage`            | all        | "Note to myself" on the form; auto-generated from the label if left blank; an automatic message follows a rename, one the user wrote is kept                            |
| `emailMe`                 | all        | whether the daily email includes this reminder. Missing means on, so check `!== false`; reminders saved before v1.5.0 have no value       |
| `earlyDays`               | all        | `1`, `3`, `7`, `14` or `30`: an email this many days before as well. Missing, `null` or anything else means off. Needs `emailMe !== false`  |
| `occurrences`             | all        | array of up to 5 upcoming ISO dates, computed in the browser (`src/utils/buildOccurrences.js`) and stored so the digest can query by date |
| `day`, `month`            | `dob`      | 1-based; required                                                                                                                         |
| `year`                    | `dob`      | optional — drives "age" / "Nth anniversary"                                                                                               |
| `occasion`                | `dob`      | `"birthday"` or `"anniversary"`                                                                                                           |
| `tamilMonth`, `tamilStar` | `tamil`    | names in English letters, e.g. `"Aani"`; resolved via `@ishubhamx/panchangam-js`                                                          |
| `starRepeat`              | `tamil`    | `"first"`, `"second"` or `"both"`: which date counts when the star comes twice in the month. Missing means `"second"`                     |
| `wish`                    | all        | `null`, or `{ by, phone, text }`: `by` is `"whatsapp"` or `"sms"`, `phone` is like `"+919876543210"` or `null`. Always replaced whole. Missing means off, if `wishHidden` is empty too |
| `wishHidden`              | all        | `null`, or the same wish locked: `{ v: 1, iv, data }`. Missing means `null`. See [Saved wishes](#saved-wishes)                            |
| `wishDoneFor`             | all        | `null`, or the date whose wish was marked as sent, e.g. `"2027-10-09"`. Stays readable. Switching the wish off sets all three to `null`   |
| `createdAt`, `updatedAt`  | all        | server timestamps                                                                                                                         |

Stored `occurrences` are checked each time the calendar or the reminders list
opens, and corrected if they are wrong or running low.

**Reads and writes without a connection.** The reminders list is always read from
the server (`getDocsFromServer`), because `getDocs` can return an empty list when
offline. Reminders and the email switch are saved with `runTransaction`, not
`addDoc`, `updateDoc` or `deleteDoc`: a transaction fails when offline, so the page
can show an error, while the others wait silently and may send the change later.

### `users/{uid}/birthdays/{id}` (old)

Written only by the first version of the app. Nothing reads it any more, but deleting an
account deletes it too.

### Deleting an account

`src/components/AccountSection.jsx` (the screen) and `src/firebase/deleteAccount.js`:

1. The user confirms in a Google window (`confirmWithGoogle.js`), which must open straight
   from the tap or the browser may block it.
2. `reminders` and `birthdays` are read from the server and deleted, 400 at a time, until
   none are left. Then the profile, and last the Firebase Auth account.
3. If something fails, **Try again** repeats step 2. Every part is safe to repeat.

Two writes could bring data back: creating a profile at sign-in, and adding a reminder.

- **Other tabs** of the same browser wait until the deletion has ended (`accountLock.js`).
- **Other devices** can use Firestore for up to an hour after the account is gone. So when
  the profile is missing, both writes first ask Firebase Auth whether the account exists.
- **Not covered:** another device saving in the last moment before the account goes, and
  a page still running a version before v1.5.3. What is left then can't be reached by any
  user, and gets no email.

### `mail/{id}` (top level)

Old way only: the Firebase Trigger Email extension's queue. The digest function writes
`{ to, message: { subject, text, html } }`; the extension delivers it. The new way
doesn't use it.

Old copies are cleared automatically: a Firestore TTL policy deletes each email about
30 days after its `delivery.startTime`, which the extension fills in. Brevo keeps its logs
for one month and never stores previews. Both are set in their consoles, not in this repo.

There is **no `active` field** anywhere in the model.

---

## Deployment model

| What                          | How                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Hosting**                   | GitHub Actions (`.github/workflows/deploy.yml`) on every push to `main`: `npm ci` → `npm run build` → `action-hosting-deploy` to the live channel. Deploys Hosting only. |
| **Cloud Functions**           | Deployed **by hand**: each by its name, as in [functions/README.md](functions/README.md). Not run by CI.                                                           |
| **Firestore rules / indexes** | Deployed manually with `firebase deploy` when changed. `firestore.indexes.json` is intentionally empty.                                                                  |

Every pull request runs all the tests and a build (`.github/workflows/checks.yml`).
The Hosting deploy uses a fixed Firebase CLI version, set in `deploy.yml`.

`firebase deploy` reads the working directory on disk, not git — so uncommitted
function code can go live. This has produced orphaned functions with no source in
the repo; the history and a planned CI fix are documented in
[functions/README.md](functions/README.md). Direct pushes to `main` are blocked
by a `.githooks/pre-push` hook and a branch-protection ruleset; work on a branch
and open a PR.

---

## Caching note

`firebase.json` keeps `/assets/**` for a year, because those file names change with every
version. Everything else is `no-cache`: the browser asks each time whether there is a newer
one, so a new version arrives the next time a page is opened. The rule is `!/assets/**`
and not `/index.html`, because the header is chosen by the address in the browser, such as
`/calendar`, before it is rewritten to `index.html`. `tests/hosting.test.js` checks this.
