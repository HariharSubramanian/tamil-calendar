# Cloud Functions — the daily reminder email and hidden wishes

- `dailyDigest`, in [`index.js`](index.js), emails each opted-in user once in the morning, with
  the reminders of that day. Most of this page is about it.
- `getMyKey` and `hideSavedWishes`, in [`wishes.js`](wishes.js), keep saved wishes and phone
  numbers locked in the database. See [Hidden wishes](#hidden-wishes).

About `dailyDigest`:

- **Runtime:** Node 22 (`package.json` → `engines.node`), `firebase-functions` v2
- **Region:** `asia-south1`
- **Schedule:** `0 * * * *` — top of every hour, for up to 540 seconds, never repeated
  after a failure. Each user is mailed on the first run at or after 06:00 **in their own
  stored timezone**.
- **Trigger type:** `onSchedule` (2nd gen) — a Cloud Scheduler job invokes the
  function over HTTP (`https://asia-south1-<project>.cloudfunctions.net/dailyDigest`)

There are **two ways of sending**, side by side, until everybody has been moved over:

| | Old way (up to v1.6.0) | New way (v1.6.1) |
| --- | --- | --- |
| Code | `index.js`, `emailFilter.js` | `directEmails.js`, `emailPlan.js`, `emailMessage.js`, `brevo.js` |
| Who sends | the Firebase **Trigger Email** extension, from the `mail` collection | the function itself, to Brevo's API |
| Early emails | no | yes |
| Its record | `lastNotified` | `sentEmails` (and `lastNotified`, for the old way) |

The setting `EMAIL_DIRECT_FOR` says who is on the new way ([`emailWay.js`](emailWay.js)):

- empty: nobody, and Brevo is never asked anything
- one user ID: only that user
- `all`: everyone
- anything else, or an ID nobody has: nobody, and every run logs an error

It is read once in each run, so nobody goes through both ways in the same run.

---

## Releasing v1.6.2

This hides saved wishes and phone numbers. Do the steps by hand, in this order, in the
**Command Prompt**. Copy one command at a time, and wait until it has finished.

**Start here, also every time you open a new window.** Go to the folder of the project:

```bat
cd /d D:\tamil-calendar-repo\tamil-calendar
```

For steps 1 to 6, go to the branch and get its newest version:

```bat
git switch feat/hide-wishes-v1.6.2
```

```bat
git pull
```

**Merge the pull request only at the end of step 6.** Before that, the website would ask for
a key that nobody gives, and no wish could be saved.

### 1. Practise restoring a backup

**Done on 30 December 2026, and it worked.** So go on with step 2. This is how it is done:

It shows that a backup works before anything is changed. It makes a second database, `restore-test`.
**Never restore over the live one, which is called `(default)`.**

1. List the backups. Copy the long name of the newest one: it begins with `projects/`.

   ```bat
   npx firebase-tools@16.0.1 firestore:backups:list --project tamil-calendar-b4044
   ```

2. Restore it into the second database. Put the long name in place of `BACKUP_NAME`.

   ```bat
   npx firebase-tools@16.0.1 firestore:databases:restore --database restore-test --backup BACKUP_NAME --project tamil-calendar-b4044
   ```

3. It can take a while. In the Firebase console, open Firestore and choose `restore-test` at the
   top. Check that your own reminders are there.
4. Delete the second database, because it has everybody's data in it. Check that the question
   says `restore-test`, and only then answer Yes.

   ```bat
   npx firebase-tools@16.0.1 firestore:databases:delete restore-test --project tamil-calendar-b4044
   ```

### 2. Make the master key, once

This makes the key and puts it straight into Google's Secret Manager. It is not shown.

```bat
node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64'))" | npx firebase-tools@16.0.1 functions:secrets:set WISH_MASTER_KEY --data-file - --project tamil-calendar-b4044
```

It worked if it says "Created a new secret version". If it stopped with an error before that
line, nothing was saved, and you can repeat it.

**Until the first wish is hidden, in step 7, nothing depends on the key.** So if it is lost or
wrong before that, it is safe to start again here: run this command again, which makes a new key,
and redo steps 3 to 6. **From the deploy in step 7 on, never run this command again.** To repair
the key after that, see [Putting the key back](#putting-the-key-back).

### 3. Write down the second copy

1. Show the key, once:

   ```bat
   npx firebase-tools@16.0.1 functions:secrets:access WISH_MASTER_KEY --project tamil-calendar-b4044
   ```

2. Save it in your password manager, and write it on paper too. It has 44 characters and ends
   with `=`. Capital and small letters are different. Never put it in a file of the project, an
   email or a chat.
3. Close the window, because the key is still shown in it. Open a new one for the next step, and
   go to the folder of the project again.

### 4. Check the second copy

1. Start the small script:

   ```bat
   node functions/checkWishKey.js
   ```

2. Paste or type the key **from your password manager**, not from the first window, and press
   Enter. Nothing shows while you type.
3. It prints `Check code:` and 16 letters and numbers. Write the code down. It isn't secret: the
   key can't be worked out from it.
4. Run the script again and type the key **from the paper**. The code must be the same.
5. If the two codes are different, one copy is wrong. Show the key again, as in step 3, compare
   both copies with it and correct the wrong one. Then do step 4 again.

### 5. Write the settings

1. Open the file. Git ignores it.

   ```bat
   notepad functions\.env.tamil-calendar-b4044
   ```

2. It must have these three lines. Keep the first one as it is, and put your check code after
   the `=` of the second. Leave the third one empty: nobody's wishes are hidden yet.

   ```
   EMAIL_DIRECT_FOR=all
   WISH_KEY_CHECK=
   HIDE_WISHES_FOR=
   ```

3. Save the file and close it.

### 6. Deploy both functions, check them, then merge

1. Install what the functions need:

   ```bat
   npm ci --prefix functions
   ```

2. Deploy both functions, **always both together**, because each one keeps the setting it was
   deployed with:

   ```bat
   npx firebase-tools@16.0.1 deploy --only functions:getMyKey,functions:hideSavedWishes --project tamil-calendar-b4044
   ```

3. In the Google Cloud console, open Cloud Scheduler, find the job with `hideSavedWishes` in its
   name, open the menu at the end of its row and choose "Force run".
4. Look at the log of `hideSavedWishes` in the Firebase console (Functions → the three dots →
   View logs).
   - Right: "Nothing to do: no wishes are being hidden".
   - Wrong: "The wish key is not the right one". The code in step 5 is not the code of the key.
     Do steps 4, 5 and 6 again. Don't merge.
5. Test that the website can reach `getMyKey`:

   ```bat
   curl -X POST -H "Content-Type: application/json" -d "{\"data\":null}" https://asia-south1-tamil-calendar-b4044.cloudfunctions.net/getMyKey
   ```

   - Right: the answer has "Please sign in."
   - Wrong key or wrong check code: "Please try again later." Do steps 4, 5 and 6 again.
   - With any other answer, don't merge.
6. Merge the pull request. It is a draft, so press "Ready for review" first.
7. In GitHub, open Actions and wait for the green tick on "Deploy to Firebase".
8. Reload the app, and change the wish of one of your own test reminders. In Firestore that
   reminder must now have the field `wishHidden`, with `null`. That proves the new website is
   live. The website can now open both kinds of wishes.

### 7. Hide the wishes: first yours, then everyone's

1. Go to the main branch:

   ```bat
   git switch main
   ```

2. Get the newest version:

   ```bat
   git pull
   ```

3. Copy your user ID from the Firebase console (Authentication → Users). Open the settings file
   as in step 5 and put the ID after `HIDE_WISHES_FOR=`.
4. Deploy both functions, with the same command as in step 6.
5. Run the job once, as in step 6. The log must say "Wishes finished", with `failed: 0`. If you
   have a wish that is still readable, `changed` must be 1 or more in this first run.
   `changed: 0` can mean that the user ID is wrong.
6. In Firestore, look at one of your reminders with a wish: `wish` is `null`, and `wishHidden`
   has only locked text.
7. In the app, on the laptop and on the phone: open the calendar and the Reminders page, open a
   wish to send, change a wish, add one and switch one off.
8. Wait about a week. Before you go on, ask users to close the app fully and open it again. Pages
   left open since before v1.6.2 don't show hidden wishes in "Wishes to send", until they are
   loaded again. Nothing is lost by that. But a new wish written for the same reminder on such a
   page takes the place of the hidden one.
9. Change the line to `HIDE_WISHES_FOR=all`, deploy both, run the job once and look at the log
   again: "Wishes finished", with `failed: 0`.

   This is the first run over all users on the real database. If the log says "The reminders could
   not be read", stop there and find out why. No wish is lost. With 300 reminders or fewer, nothing
   was changed. With more, some wishes may already be hidden, and the app can open them.

Backups made before that still have the readable wishes, until they are deleted by themselves:
after 7 days, and the Sunday ones after 14.

### 8. The way back

**An older website can't open hidden wishes.** So first make all of them readable again:

1. Change the line to `HIDE_WISHES_FOR=undo` and deploy both functions.
2. Run the job once from Cloud Scheduler.
3. Run it again. The log must say `changed: 0` and `failed: 0`. If it doesn't, stop here.
4. Only then may an older website go live. `undo` stays deployed for as long as it is live.

If only `getMyKey` is broken, hidden wishes can't be opened, and no wish can be saved, until it
works again. Everything else goes on: other reminders, other changes and the emails.

---

## Hidden wishes

**What it does.** Whoever looks at the database sees locked text in place of a wish and its
number. Names, notes and dates stay readable. **What it doesn't do:** the owner of the project
has the master key, and could still unlock a wish on purpose. Never write that nobody can read
them.

| File | What it does |
| --- | --- |
| [`wishes.js`](wishes.js) | the two functions, `getMyKey` and `hideSavedWishes` |
| [`wishKeys.js`](wishKeys.js) | makes each user's key from the master key. Never change it: saved wishes depend on it |
| [`wishLock.js`](wishLock.js) | locks and opens a wish: a copy of `src/utils/wishLock.js` |
| [`hideFor.js`](hideFor.js) | reads the setting `HIDE_WISHES_FOR` |
| [`checkWishKey.js`](checkWishKey.js) | run by hand: prints the check code of a key |

- **`getMyKey`** gives a signed-in user their own key, and says whether hiding is on for them. It
  never receives a wish. The website locks and opens wishes itself.
- **`hideSavedWishes`** runs every day at 03:30 Indian time. It hides wishes that are still
  readable, each in its own transaction, and changes no other field. It starts no new reminder
  after 480 seconds; the next day goes on. A wish in an unknown form is left alone, with an error.

The setting `HIDE_WISHES_FOR`:

- empty: nobody
- one user ID: only that user
- `all`: everyone
- `undo`: nobody, and the daily job makes hidden wishes readable again
- anything else: nobody, and an error in the log

Both functions first check that the master key fits `WISH_KEY_CHECK`. If it doesn't, they log
**"The wish key is not the right one"** and change nothing.

### Never lose the master key

**Without it, hidden wishes are lost for ever.** Once a wish is hidden:

- Never make a new key. Set `WISH_MASTER_KEY` again only to put the same key back, as below.
- Never delete `WISH_MASTER_KEY`, and never delete or destroy a version of it.
- Never run `functions:secrets:prune` or `functions:secrets:destroy`. They can destroy it.
- If a command asks to "re-deploy the functions and destroy the stale versions", type `n` and
  press Enter. Don't just press Enter: that means **Yes**.
- If a deploy asks for the value of `WISH_MASTER_KEY`, press Ctrl+C. The key is missing in Secret
  Manager. Put it back first.
- Keep both copies, in the password manager and on paper.

### Putting the key back

Only if the newest version in Secret Manager is wrong, or the secret is gone. Use the **same** key,
from your second copy. Never make a new one.

1. Check your copy first, as in step 4 of the release. The code must be the one after
   `WISH_KEY_CHECK=` in `functions/.env.tamil-calendar-b4044`. If it isn't, try the other copy.
   Leave the code in the file as it is.
2. Run this, and paste the key when it asks. Nothing shows while you paste.

   ```bat
   npx firebase-tools@16.0.1 functions:secrets:set WISH_MASTER_KEY --project tamil-calendar-b4044
   ```

3. If it asks about the stale versions, type `n` and press Enter.
4. Deploy both functions:

   ```bat
   npx firebase-tools@16.0.1 deploy --only functions:getMyKey,functions:hideSavedWishes --project tamil-calendar-b4044
   ```

5. Run the job once from Cloud Scheduler and look at the log of `hideSavedWishes`. The key is right
   if "The wish key is not the right one" is **not** there.

### Good to know

- **Every deploy of functions needs the key and all three lines** of
  `functions/.env.tamil-calendar-b4044`, also a deploy of only `dailyDigest`, because Firebase
  checks the settings of the whole folder.
- **If somebody asks to have their number removed**, it can no longer be found by searching the
  database. Ask who saved it, or use `undo` first.
- **Known limit:** if somebody switches a wish off on a page that has been open since before
  v1.6.2, the hidden wish can show again. Switching it off again in the new version removes it.
- **Logs** have user IDs, reminder IDs and counts only. Never log a wish, a number, a name, a key,
  or an error's own text.

### Tests

`npm test` checks the keys, the lock and the setting (`tests/wishLock.test.js`).
`npm run test:integration` runs both real functions against the emulators, with made-up keys, and
stops the job at every step (`tests/integration/wishes.test.js`).

---

## Releasing v1.6.1

Do these by hand, in this order, in an ordinary terminal in the main folder of the
project, on the branch of v1.6.1. Wait a day or more between steps 3, 4 and 5.

**Merge the pull request only in step 6.** Merging puts the app live, and its form promises
early emails, which the old way never sends.

1. **Let the function in to Brevo.** First check two things in Brevo:
   `ninaivootal.tamilcalender@gmail.com` is a verified sender, and unknown IP addresses are
   not blocked (Settings → Security → Authorized IPs; see "Blocked addresses" below).

   Then open an ordinary terminal **outside the project folder**, and do these in order:

   ```bash
   npx --yes @getbrevo/cli@2.6.2 login
   npx --yes @getbrevo/cli@2.6.2 app create --name "Ninaivootal emails" --distribution private --m2m --scopes "transactional.email:read,transactional.email:write"
   ```

   The second one shows a client ID, but Brevo hides the client secret. To show it, use
   the app's own ID in place of `<id>`:

   ```bash
   npx --yes @getbrevo/cli@2.6.2 app credentials --app-id <id> --reveal-secret
   ```

   Save the client ID and the client secret, each with its own command, and paste the
   value when it asks. Never put them anywhere else.

   ```bash
   npx firebase-tools@16.0.1 functions:secrets:set BREVO_CLIENT_ID --project tamil-calendar-b4044
   npx firebase-tools@16.0.1 functions:secrets:set BREVO_CLIENT_SECRET --project tamil-calendar-b4044
   ```

   Sign out, and close the terminal, because the secret was shown in it:

   ```bash
   npx --yes @getbrevo/cli@2.6.2 logout
   ```

2. **Write down who is on the new way**: nobody. Make the file
   `functions/.env.tamil-calendar-b4044` with this one line. Git ignores the file.

   ```
   EMAIL_DIRECT_FOR=
   ```

3. **Deploy with nobody on the new way:**

   ```bash
   npx firebase-tools@16.0.1 deploy --only functions:dailyDigest --project tamil-calendar-b4044
   ```

   Emails go on as before. Check that the next runs have no errors, and that the next
   morning's email arrives.

4. **Only you.** Copy your user ID from the Firebase console (Authentication → Users), put
   it after `EMAIL_DIRECT_FOR=`, and deploy again. Save a reminder for today, and look at
   the email in Gmail, also on a phone.
5. **Everyone.** Change the line to `EMAIL_DIRECT_FOR=all` and deploy again. Check that the
   next run has no errors.
6. **Merge the pull request** the same day, because the new privacy page describes the new
   way. Then save a reminder with an early email that is due today, and check that it
   arrives after the next full hour.

**Going back**: empty the line again and deploy. It is safe at any time of the day: the
new way also keeps `lastNotified`, so the old way knows what was sent. Two limits: early
emails stop, although the form still offers them, and an email whose result is still unknown at that moment
("Result unknown" in the log) can come a second time. The extension must still be there.

**If the secret leaks**: make a new one with the Brevo command `app secret rotate` (sign in
first and sign out afterwards, as in step 1), save it as `BREVO_CLIENT_SECRET`, and deploy
at once. The old one may stop working immediately; until the deploy, no emails go out the
new way, and they are tried again every hour. A pass that was already given works for up to
an hour more.

**Blocked addresses**: Brevo may start blocking unknown IP addresses by itself after about
30 days, and emails the owner of the account. The function has no fixed address, so this
blocking must stay off (Settings → Security → Authorized IPs). Look there first if emails
stop about a month after the release.

### Removing the extension

Only after `all` has worked for at least two weeks without going back, and before
31 March 2027, when Firebase Extensions shuts down. Going back is impossible afterwards.

1. In the `mail` collection, check that nothing new has been added since step 5.
2. Uninstall Trigger Email in the Firebase console (Extensions), and delete the SMTP key
   in Brevo if nothing else uses it.
3. Leave the 30-day limit on `mail` on until the collection is empty.
4. In the code: remove the old way and `EMAIL_DIRECT_FOR` (v1.7.1 in the roadmap).

---

## The new way

[`directEmails.js`](directEmails.js) is one run:

1. **Get a pass** from Brevo (see "The pass" below). Without one, the run ends here.
2. **Read** the users with `notifyByEmail == true` who are on the new way, their addresses
   from **Firebase Auth**, and Brevo's **blocked list**.
3. **For each user**, if it is 06:00 or later where they are: settle emails whose result is
   unknown, then let [`emailPlan.js`](emailPlan.js) choose what is due.
4. **Send**, the users with something today first. [`emailMessage.js`](emailMessage.js)
   writes one email with today's and early reminders. No new email is started after 480
   seconds; the rest wait for the next hour.

### Never twice, never lost

Each email of a reminder has a key in `users/{uid}.sentEmails`, such as
`2027-01-15_<id>_day` or `2027-01-15_<id>_early7`. Sending has three steps:

1. **Claim**: a transaction writes the keys as `{ state: "sending", at, tag }`. The email is
   written before the claim is saved, so a reminder that breaks it leaves no claim.
2. **Send**, with the claim's random `tag`. Every call to Brevo has a limit of 15 seconds.
3. **Confirm**: `{ state: "sent", at }`, or the claim is taken back if Brevo refused.

| What happens | What follows |
| --- | --- |
| no pass | nothing is claimed; tried again every hour |
| accepted (201, 202) | sent |
| 400 | only this email failed; tried again every hour |
| other 4xx, such as 401 (pass) or 429 (too many) | claim taken back, and the run stops |
| no answer, 408 or 5xx | nobody knows. After 30 minutes, a later run asks Brevo whether an email with that tag exists, and sends again only if not. If Brevo can't say for 3 hours, it is sent again |
| three without an answer in a row | the run stops |

Two runs at the same time are safe, because the second one sees the first one's claims.
Entries are removed 45 days after the reminder's date. `checkedTo` is the last finished
day: from it, a missed early email is found and sent up to 3 days late, with the true
number of days. An email for the day itself is lost only if Brevo is down, or gives no pass, all day.

### Early emails

`earlyDays` on a reminder is 1, 3, 7, 14 or 30; anything else means off. It needs the
reminder's own switch and the main one. A star reminder with "both dates" gets one only
for the first of the two. The form shows the next date with `src/utils/earlyEmail.js`;
tests check that it agrees with `emailPlan.js`.

### Unsubscribed and blocked

- **Unsubscribed** in an email: the function sets `notifyByEmail: false`, so Settings shows
  the truth, and `emailStopped: "unsubscribed"`. If the user switches email on again, the
  next run unblocks the address in Brevo first.
- **Any other block** (bounced, spam): only an error in the log, every hour. Look at it in Brevo.

### The pass

The function has no API key. In every run it shows Brevo its client ID and secret, and gets
a pass (OAuth 2.0 "client credentials", which Brevo recommends for servers). A pass lasts
about an hour, longer than a run can take, and is only for our transactional emails. It is
never saved and never logged.

The two secrets are `BREVO_CLIENT_ID` and `BREVO_CLIENT_SECRET`, given only to
`dailyDigest`. While `EMAIL_DIRECT_FOR` is empty, they are not read, and no pass is asked for.

**No yearly change of a key is planned.** Brevo's documents do not say whether a client
secret ever expires. If it does, or anything else is wrong with it, every run logs the error
**"Brevo gave no pass"** with the status: 400 or 401 most likely means the ID or the secret,
429 too many requests, 5xx or "no answer" a problem at Brevo. Nothing is claimed then, and
the next hour tries again. The run only makes sure that today doesn't count as finished in
`checkedTo`, so that an early email due today is still found tomorrow.

### Logs

Logs have user IDs and statuses only. Never log an error's own text: it can contain a name,
an address or the pass. **Whatever needs a person is logged as an error**, so an alert on
`severity>=ERROR` for `dailyDigest` finds it.

In an emulator,
[`brevo.js`](brevo.js) refuses the real Brevo and takes only a fake one on the same computer.

### Tests

`npm test` checks the words and the rules (`tests/emailMessage.test.js`,
`tests/emailPlan.test.js`). `npm run test:integration` runs the real function against the
emulators and a fake Brevo (`tests/integration/directEmails.test.js`), also stopping it
before and after every step. No email is ever sent.

---

## The old way

Everything from here to "Tamil dates" is only about users who are not on the new way.

### How a run works

The function runs every hour. `sendDigests()`:

1. **Query users** where `notifyByEmail == true`.
2. **For each user**, in a plain loop:
   - look up the user's email in **Firebase Auth** (never in the profile, which
     the user can change); skip if the Auth record is missing or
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

Nothing in the old way talks to SMTP. The function only writes
`{ to: [authEmail], message: { subject, text, html } }` to `mail/{id}`, where
`authEmail` comes from Firebase Auth. Reminder text is HTML-escaped before it
reaches the body, and line breaks are stripped from the subject. The Firebase
**Trigger Email** extension watches that collection and sends via Brevo SMTP.
Sender-domain and deliverability work is tracked in [`../ROADMAP.md`](../ROADMAP.md).

---

## Both ways

### Tamil dates are never computed here

Occurrence dates are computed in the browser (`src/utils/buildOccurrences.js` →
`reminderDates.js` → `starDate.js`, using `@ishubhamx/panchangam-js`) and
persisted on each reminder. The function only compares dates with the
`occurrences` array, which keeps it free of Panchangam logic. `emailMessage.js` has a copy
of the Tamil names, because the function can't use files outside this folder; a test
compares them.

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

Functions are deployed **manually**, each by its name. The emails:

```bash
npx firebase-tools@16.0.1 deploy --only functions:dailyDigest --project tamil-calendar-b4044
```

And the hidden wishes, always both together:

```bash
npx firebase-tools@16.0.1 deploy --only functions:getMyKey,functions:hideSavedWishes --project tamil-calendar-b4044
```

Every deploy, also of only one function, needs the secrets `BREVO_CLIENT_ID`,
`BREVO_CLIENT_SECRET` and `WISH_MASTER_KEY`, and the lines `EMAIL_DIRECT_FOR`,
`WISH_KEY_CHECK` and `HIDE_WISHES_FOR` in `functions/.env.tamil-calendar-b4044`. Without a line it
asks for its value. **On another computer that file is missing**: copy the current values
first, or everybody could go back to the old way of sending, and wishes could be saved readable.

`firebase deploy` reads the `functions/` folder **on disk**, not git. Uncommitted
or since-deleted code can be live and stay live, and the deployed set only
changes when someone runs the command.

The bare `--only functions` from `npm run deploy` still works from an interactive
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
function it names, so `getMyKey` and `hideSavedWishes` must be added to the workflow by
hand, and this repo is not a full source of truth for the deployed function set
until the orphan is deleted. The job will also
need the three settings, because the file with them is not in git. Full roadmap context
in [`../ROADMAP.md`](../ROADMAP.md).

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
