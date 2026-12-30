# Changelog

All notable changes to this project are documented here.

## [1.6.2] — not released yet

### Changed

- Saved wishes and their phone numbers can be stored locked, so that looking in the database shows only locked text. This is switched on step by step, first for one user and then for everyone. Until then, wishes are saved as before. Names, notes and dates stay readable
- Saving a new or changed wish needs one more answer from the server. If it doesn't come, nothing is saved, the form says so, and everything typed stays
- A change to another part of a reminder no longer saves its wish again. So a form that was open for a long time can't bring an older wish back

### Added

- A daily job that hides wishes saved before, and can make all of them readable again
- `functions/checkWishKey.js`, to check the second copy of the master key without showing it

## [1.6.1] — 2026-12-30

### Added

- "Also email me early" on the form: 1 day, 3 days, 1 week, 2 weeks or 1 month before the date, with the date of the next early email. It starts at Off, also for reminders already saved
- A new look for the reminder email: the day and the date, the event, the age or the years, the Tamil month and star in Tamil, your own note, and a button that opens the app
- The subject says what it is, such as "Today: Amma's birthday" or "In 1 week: Appa's birthday"
- An email that could not be sent is tried again every hour, and an early one for up to 3 days
- Pressing "Unsubscribe" in an email switches "Email reminders" off in Settings. Switching it on again works

### Changed

- The daily email function can send straight to Brevo, without the Firebase Trigger Email extension. It uses no fixed API key: every run gets a new pass from Brevo, which lasts about an hour and is only for the app's own emails. Users are moved over step by step; until then their emails, and the look of them, stay as they were
- The privacy page says when emails come, what is in them, and what is recorded about them

### Fixed

- After flying west, a day that comes round again is not emailed twice (for users on the new way)

### Removed

- The copy of the name and email address in each profile. Nothing read it

## [1.6.0] — 2026-12-29

### Added

- "Save a wish to send" on the form: a wish for WhatsApp or SMS, with a phone number if you like. You send it yourself, from your own number; the app never sends anything
- "Wishes to send" at the top of the calendar and the Reminders page, from the day before the date until 3 days after it
- A page that opens WhatsApp or SMS with the wish typed. The wish can be changed for this year or copied, and marked as sent. On a laptop, an SMS wish asks you to use your phone
- The privacy page explains what is kept with a wish, and has an address to write to
- For developers: `npm run try` starts the app with sample reminders, without live data

### Changed

- "Alert Message" on the form is now called "Note to myself", and says where it is shown
- While wishes are waiting, phones hide the "Coming up" line on the calendar, and laptops leave those reminders out of "Coming up"

## [1.5.7] — 2026-12-28

### Added

- A new home page, before signing in. It shows today on a calendar sheet, with its Tamil date and star, an example birthday, and what the app does, in English and Tamil. The "Sign in with Google" button shows without scrolling, also on small phones

### Changed

- When signing in fails, the message is in plain words, and says what to do if the browser blocked the Google window. Closing the Google window shows no message, and an old message goes away when the button is pressed again
- "Coming up" on the calendar says "tomorrow" instead of "in 1 day"
- The reminders list says "Birthday" instead of "Date of Birth"
- The Tamil privacy page uses "திருமண நாள்" for an anniversary, the same as the home page

## [1.5.6] — 2026-12-28

### Added

- Dark mode. "Appearance" in Settings has Automatic, Light and Dark. Automatic is the default, and follows the phone or laptop. The choice is only for that device
- An effect when the calendar changes month, by swiping or with the arrows. "When the month changes" in Settings has Card stack (the default), Book page, Wall calendar, Tear-off sheet and No effect. Nothing moves if the device asks for less motion
- After "Today" is pressed, the months move with the same effect, like flipping through a calendar: one page for each month, and at most four. Then a soft ring grows out of today's date and fades

### Changed

- "Today" looks like the other plain buttons, with a small calendar showing today's number, so "+ Add" is the only solid blue button on the calendar. With the keyboard, the focus then goes to today's date
- "Settings" stays at the top of its page while the rest is loading, or could not be loaded
- Very old browsers always get the whole phone layout, instead of a mix of the phone and laptop layouts

## [1.5.5] — 2026-12-28

### Added

- The chosen day shows its Tamil month, day and star at sunrise, such as "மார்கழி 12 · ஆயில்யம்"
- On laptops, every date shows its Tamil day number, and the Tamil month name where a month starts
- "Edit" beside each reminder of the chosen day, and "Add a reminder for this date", which fills in the day and month. Both return to the same date, or to the reminder's next date if it moved
- Swipe sideways on the month to change it
- On laptops, the reminders under "Coming up" are buttons that open their date

### Changed

- On laptops, the whole month fits in the window without scrolling, even with six weeks
- On laptops, names on the dates take one line each, with "+1", "+2" and so on for the rest. Small boxes show a dot
- On laptops, "Coming up" leaves out what the chosen day already shows
- Full dates on the calendar are always written like "Sunday, 27 December 2026"
- "+ Add" always opens an empty form, even from a filled-in one
- The installed app can be turned sideways

### Removed

- The "Reminder" tag, and the email address at the bottom of the calendar. The address is still in Settings

## [1.5.4] — 2026-12-27

### Added

- A menu on every page: Calendar, Reminders and Settings. It is at the bottom on phones and tablets, and at the top on laptops. Phones hide it while you add or edit a reminder
- A laptop layout. The calendar is large, with names on the dates, and the chosen day and the next three reminders beside it. Reminders are in two columns
- Dates and reminders can be opened with the keyboard, and a screen reader reads out the full date
- Automatic tests of the look at five screen sizes: nothing cut off or behind the menu, readable colours, and everything big enough to tap

### Changed

- A deeper blue, and darker grey text and form borders, so that everything is easier to read
- Bigger text and arrows on the calendar, and everything you can tap is at least 44 pixels high
- "All Reminders" is now "Reminders". "Edit" and "Delete" are bigger, with words on laptops, and reminders for next year or later are no longer faded
- "Sign out" is now in Settings
- On phones and tablets, "Today" is at the top of the calendar, beside "+ Add", so it never crowds the name of the month
- On tablets, pages are wider
- On the form, the day and the month each have their own label

### Fixed

- The loading screen is shown while the app finds out who is signed in, instead of a blank page

### Removed

- Unused code for phone notifications, which delayed the start
- The "View all" button, the Settings icon and the Close buttons that the menu replaces

## [1.5.3] — 2026-12-27

### Added

- A privacy page in English and Tamil, linked from the sign-in page and Settings. It opens without signing in
- "Delete my account" at the bottom of Settings. After you confirm with Google, it deletes all your reminders, your profile and your account

### Changed

- New versions of the app arrive the next time a page is opened, instead of up to an hour later
- A page left open on another tab or device can't save a new reminder for an account that has been deleted

## [1.5.2] — 2026-12-27

### Fixed

- The calendar now names both Tamil months of the month on screen, such as "கார்த்திகை – மார்கழி மாதம்" for December. Before, June and July both said ஆனி, and மார்கழி was never shown
- A calendar left open overnight now moves to the new day, unless you had picked another date or month
- A birthday or anniversary saved by an old version with a year such as "90" no longer shows an age such as "turning 1937". The saved reminder is not changed
- On a small phone, the "Today" button no longer covers the name of the month

### Changed

- The GitHub workflows use newer versions of their checkout and Node.js steps

### Known problems

- After flying west, a day that comes round again can be emailed twice. Planned for v1.6

## [1.5.1] — 2026-12-27

No change to the app or the daily email.

### Added

- Automatic tests for the whole app: more date rules, saving and loading, the database rules, the real daily email function, and every screen at phone and computer sizes, with and without a connection
- Commands for them: `npm run test:integration`, `npm run test:screens` and `npm run test:all`. They use Firebase emulators on your own computer, never live data
- A check that the live website contains no test code

### Changed

- Every pull request now runs all of the tests, and keeps screenshots when a screen test fails

### Known problems

Found by the tests, and not fixed yet

- The calendar says ஆனி for both June and July, and never says மார்கழி
- A calendar left open overnight still has yesterday selected
- A birth year saved as "90" by an old version shows an age such as "turning 1937"
- After flying west, a day that comes round again can be emailed twice

## [1.5.0] — 2026-12-27

### Added

- An "Email me on the day" switch on each reminder. It is on for new reminders and for all the ones you already have
- The reminders list marks a reminder "Email off" when its switch is off
- Settings lists the reminders that have email off
- A note on the reminder form when all email is off in Settings
- Automatic tests for which reminders the daily email includes

### Changed

- The daily email leaves out reminders with email off, and isn't sent when all of that day's reminders are off
- The email switch in Settings is easier to use: tap anywhere on its row, "On" or "Off" is written out, and the off colour is darker

## [1.4.4] — 2026-12-27

### Fixed

Without a connection

- The reminders list and the calendar show an error instead of looking empty
- Adding, editing or deleting a reminder, and changing the email switch, show "Please check your connection and try again" instead of waiting without a message
- A change that failed is no longer sent later by itself, and trying again can't add the same reminder twice
- What you typed stays in the form when a save fails

Display

- The Delete button shows "Deleting…" while it works, and a failed delete always shows its error under the right reminder

## [1.4.3] — 2026-12-27

### Added

- Every pull request now runs the tests and a build automatically

### Changed

- The website is deployed with a fixed version of the Firebase CLI, so a new release of it can't stop a deployment

## [1.4.2] — 2026-12-27

### After updating

- Open the app once, so the dates used for your emails are corrected
- If a star comes twice in the same Tamil month, the app now uses the second date. If your family follows the first date, edit the reminder and choose "First date"

### Added

- When a star comes twice in a Tamil month, choose the first date, the second date or both. Existing star birthdays use the second date until edited
- Automatic tests for the date rules (`npm test`)

### Changed

- Star dates are calculated much faster, so saving a star birthday and opening the calendar no longer pause
- The website is now deployed with Node 22, because the Firebase CLI no longer runs on Node 20

### Fixed

Dates

- Margazhi star birthdays that fall in January now appear on the calendar, with the right countdown and email date
- A star that never reaches a sunrise in its month now gets a date (the day it begins) instead of being skipped that year
- Star birthdays no longer land just outside their Tamil month
- A star that is still there on the first morning of a Tamil month, having begun in the month before, is no longer counted as a new date
- Star dates are the same on every device, whatever its time zone
- English dates no longer show a day early in time zones west of London
- 29 February birthdays appear only in leap years, matching the email; the calendar used to show 1 March
- Dates that don't exist, such as 31 April, can no longer be saved. Ones already saved are marked in the list
- Wrong email dates stored by earlier versions are corrected when the calendar or the reminders list opens

Saved data

- If a reminder fails to load for editing, the form is not shown, so saving can't overwrite it
- Correcting stored email dates in the background no longer undoes an edit made at the same time

Display

- The reminders list shows the date and age of the next birthday, and tapping it opens that date
- Renaming a reminder also updates its automatic message; messages you wrote are kept
- The calendar no longer shows dates such as "February 31"
- Countdowns update by themselves when the app is left open overnight
- A failed delete shows an error message
- Settings no longer shows email as On when the saved choice couldn't be loaded
- Birth years in the future are rejected, and negative ages are never shown

## [Unversioned] — 2026-10-22

### Security

- The daily email is now sent to the address on the user's Google sign-in (Firebase Auth), not the editable copy stored in their profile
- Reminder text is HTML-escaped in the daily email, and line breaks are stripped from the subject line
- Removed an unused public-read `festivals` rule from `firestore.rules`
- Added an explicit deny rule for the `mail` collection, so no client can read or write it

### Fixed

- One user's malformed reminder or failed read no longer stops the hourly email run for every other user

## [Unversioned] — 2026-09-08

### Changed

- Cloud Functions runtime upgraded from Node 20 to Node 22

## [1.4.1] — 2026-09-06

### Changed

- The daily digest now sends at 6:00 AM in **each user's own timezone** instead of a fixed 6:00 AM IST. The scheduled function runs hourly and mails each user on the first run past 6:00 AM local; a missing or unrecognised timezone falls back to IST.

### Fixed

- A reminder added later in the day is now included in that day's email. Previously the morning send marked the whole day done, so anything added afterwards waited until the next day. The function now tracks which reminders it has already mailed and sends only the new ones.

## [1.4.0] — 2026-09-05

### Added

- Daily email digest — a single email at 6:00 AM IST listing the reminders that fall that day, sent to users who have email reminders switched on
- Settings page with an account-level toggle for the daily email
- Reminders now store their upcoming occurrence dates, so the email knows what's due without recalculating Tamil dates

### Fixed

- The Tamil date cache could return the wrong date for a newly added reminder before it was saved (it was keyed on the reminder's ID, which doesn't exist yet at that point)

## [1.3.0] — 2026-06-21

### Changed

- Renamed the app to நினைவூட்டல்கள் (Ninaivootal); updated manifest name, short name, and page title
- Updated the PWA theme colour to the new blue (#3B82C4), matching the app's palette
- Fixed manifest and icon paths to load correctly from the site root

### Added

- One-time notice for users with the app already installed, explaining how to refresh the home-screen name (auto-hides after the migration window)

## [1.2.0] — 2026-06-21

### Added

- Branded loading screen (app icon + spinning ring) while reminders load, on both the calendar and the reminders list
- "Couldn't load — Retry" state if loading fails or times out

### Changed

- Recoloured the whole app to a blue/navy palette derived from the logo, with colours centralized in one theme file

## [1.1.0] — 2026-06-21

### Added

- Edit reminders — pencil icon opens the form pre-filled; saving updates the reminder
- Delete reminders — dustbin icon with a confirmation step before deleting
- "All Reminders" list page, split from the add form (separate routes: /reminders/add and /reminders/list)
- Reminders list sorted by next occurrence, split into "Upcoming this year" and "Earlier this year" sections, each with an "in N days" countdown
- Click a reminder in the list to jump the calendar to that date
- "Today" button on the calendar to return to the current month and date
- Today's date selected by default when the calendar opens, showing its reminders

### Changed

- Calendar now selects today by default and shows that day's reminders on load

### Removed

- Hardcoded festival calendar (festivals.js) — festival display was already disabled; the data file is now removed (a dynamic festival source is planned for a future version)

## [1.0.0] — 2026-06-20

### Added

- Reminders: date of birth, anniversary, and Tamil star (nakshatram) birthday
- Tamil star dates calculated automatically from Tamil month + star
- Yearly recurrence — dates recalculated per year automatically
- Upcoming reminder banner on the calendar
- Google sign-in
- Bilingual (Tamil + English) landing page
