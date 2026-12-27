// Which reminders the daily email includes. Run with: npm test
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { remindersToEmail } from "../functions/emailFilter.js";

// Looks like a saved Firestore reminder to the filter.
const saved = (id, fields = {}) => ({ id, data: () => ({ label: id, ...fields }) });
const chosen = (docs, sentIds = []) =>
  remindersToEmail(docs, sentIds).map((d) => d.id);

describe("email on or off for each reminder", () => {
  test("a reminder saved before the switch existed is emailed", () => {
    assert.deepEqual(chosen([saved("old")]), ["old"]);
  });

  test("a reminder with email on is emailed", () => {
    assert.deepEqual(chosen([saved("on", { emailMe: true })]), ["on"]);
  });

  test("a reminder with email off is not emailed", () => {
    assert.deepEqual(chosen([saved("off", { emailMe: false })]), []);
  });

  test("only the reminders with email off are left out of a mixed day", () => {
    const docs = [
      saved("old"),
      saved("off", { emailMe: false }),
      saved("on", { emailMe: true }),
    ];
    assert.deepEqual(chosen(docs), ["old", "on"]);
  });

  test("nothing is left to email when every reminder is off", () => {
    const docs = [
      saved("a", { emailMe: false }),
      saved("b", { emailMe: false }),
    ];
    assert.deepEqual(chosen(docs), []);
  });

  test("a reminder already emailed today is not emailed again", () => {
    const docs = [saved("sent"), saved("new", { emailMe: true })];
    assert.deepEqual(chosen(docs, ["sent"]), ["new"]);
  });

  test("a reminder switched back on the same day is emailed", () => {
    const before = [saved("a"), saved("b", { emailMe: false })];
    const sentIds = chosen(before);
    const after = [saved("a"), saved("b", { emailMe: true })];
    assert.deepEqual(chosen(after, sentIds), ["b"]);
  });
});
