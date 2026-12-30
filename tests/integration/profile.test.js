// The user's profile and the main email switch, with the app's own code.
import { after, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { closeApp, profiles, signInAsNewUser } from "../support/app.js";
import { readDocument, writeDocument } from "../support/emulators.js";

const { getUserProfile, setNotifyByEmail, upsertUserProfile } = profiles;

let user;
const stored = () => readDocument(`users/${user.uid}`);

beforeEach(async () => {
  user = await signInAsNewUser("Meena");
});
after(closeApp);

describe("user profile", () => {
  test("the first sign-in creates it with email on", async () => {
    assert.equal(await getUserProfile(user.uid), null);
    await upsertUserProfile(user);
    const { createdAt, updatedAt, ...profile } = await stored();
    assert.deepEqual(profile, {
      notifyByEmail: true,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    assert.ok(Date.parse(createdAt) && Date.parse(updatedAt));
  });

  test("signing in again keeps email off, refreshes the time zone and removes the old copies", async () => {
    await writeDocument(`users/${user.uid}`, {
      email: "old@example.com",
      displayName: "Old name",
      notifyByEmail: false,
      timezone: "America/New_York",
      lastNotifiedDate: "2026-09-05",
      sentEmails: { "2026-09-05_r1_day": { state: "sent", at: 1 } },
      checkedTo: "2026-09-05",
      emailStopped: "unsubscribed",
    });
    await upsertUserProfile(user);
    const profile = await stored();
    assert.equal(profile.notifyByEmail, false);
    assert.ok(!("email" in profile) && !("displayName" in profile));
    assert.equal(
      profile.timezone,
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
    // The function's own fields stay.
    assert.equal(profile.lastNotifiedDate, "2026-09-05");
    assert.deepEqual(profile.sentEmails, { "2026-09-05_r1_day": { state: "sent", at: 1 } });
    assert.equal(profile.checkedTo, "2026-09-05");
    assert.equal(profile.emailStopped, "unsubscribed");
  });

  test("nobody signed in means nothing is saved", async () => {
    assert.equal(await upsertUserProfile(null), null);
    assert.equal(await getUserProfile(undefined), null);
  });
});

describe("main email switch", () => {
  test("off and on again are saved, and nothing else changes", async () => {
    await upsertUserProfile(user);
    const before = await stored();
    for (const on of [false, true]) {
      await setNotifyByEmail(user.uid, on);
      assert.equal((await getUserProfile(user.uid)).notifyByEmail, on);
      const { updatedAt, ...after } = await stored();
      const { updatedAt: earlier, ...rest } = before;
      assert.deepEqual(after, { ...rest, notifyByEmail: on });
      assert.ok(updatedAt >= earlier);
    }
  });

  test("changing it fails when there is no profile", async () => {
    await assert.rejects(setNotifyByEmail(user.uid, false));
    assert.equal(await stored(), null);
  });
});
