// ===========================================================================
// functions/emailFilter.js
// Chooses which of today's reminders go into a user's email. Kept apart from
// index.js, with no Firebase code, so `npm test` can check it.
// ===========================================================================

// A reminder with no `emailMe` field was saved before v1.5.0 and counts as on.
// That is why this is checked here and not in the Firestore query: a query on
// `emailMe` would leave those reminders out.
function wantsEmail(reminder) {
  return reminder.emailMe !== false;
}

// `docs` are today's reminders and `sentIds` the ones already emailed today.
// Reminders with email off are left out completely, so they are never recorded
// as sent, and one switched back on later the same day is still emailed.
function remindersToEmail(docs, sentIds) {
  return docs.filter((d) => !sentIds.includes(d.id) && wantsEmail(d.data()));
}

module.exports = { remindersToEmail };
