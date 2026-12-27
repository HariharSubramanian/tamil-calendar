// Shared by every screen test: a fixed date, a blocked internet, a new user for
// each test, and short names for things on the pages.
import process from "node:process";
import { test as base, expect } from "@playwright/test";
import {
  readCollection,
  readDocument,
  writeDocument,
} from "../support/emulators.js";

export { expect };
export const TODAY = "2027-01-11T10:00:00+05:30"; // a Monday
export const CONNECTION = "Please check your connection and try again.";

const isLocal = (url) => ["127.0.0.1", "localhost"].includes(url.hostname);
// Requests the live app makes too: its font, the script for the Google window
// (loaded ahead of time on phones), and the small picture Firestore asks for to
// find out if there is any internet.
const isExpected = (url) =>
  /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) ||
  url.href.startsWith("https://apis.google.com/js/api.js") ||
  url.href.startsWith("https://www.google.com/images/cleardot.gif");
let people = 0;

export const test = base.extend({
  // Every request to the internet is stopped, and an unexpected one fails the
  // test.
  page: async ({ page, context }, run) => {
    const outside = [];
    const crashes = [];
    await context.route(
      (url) => /^https?:$/.test(url.protocol) && !isLocal(url),
      (route) => {
        const url = new URL(route.request().url());
        if (!isExpected(url)) outside.push(url.href);
        return route.abort();
      },
    );
    page.on("pageerror", (error) => crashes.push(error.message));
    await page.clock.setFixedTime(TODAY);
    await run(page);
    expect(outside, "requests to the internet").toEqual([]);
    expect(crashes, "errors in the page").toEqual([]);
  },

  // Signs in as somebody new. `saved()` and the rest look at the database.
  person: async ({ page }, run, testInfo) => {
    const id = `p${testInfo.parallelIndex}-${process.pid}-${Date.now()}-${++people}`;
    await run(await signIn(page, id));
  },
});

export async function signIn(page, id) {
  const email = `${id}@example.com`;
  await page.goto("/");
  await expect(button(page, "Sign in with Google")).toBeVisible();
  const google = { sub: id, email, name: "Meena", email_verified: true };
  const uid = await page.evaluate((g) => window.signInForTest(g), google);
  await expect(button(page, "View all")).toBeVisible();
  // The app writes the profile in the background after signing in.
  await expect.poll(() => readDocument(`users/${uid}`)).not.toBeNull();
  return {
    uid,
    email,
    saved: () => readCollection(`users/${uid}/reminders`),
    profile: () => readDocument(`users/${uid}`),
    // Puts reminders straight into the database, then opens a page.
    has: async (...reminders) => {
      for (const [i, reminder] of reminders.entries()) {
        await writeDocument(`users/${uid}/reminders/r${i}`, {
          createdAt: new Date(Date.UTC(2026, 0, 1 + i)),
          ...reminder,
        });
      }
    },
  };
}

export const birthday = (label, day, month, more = {}) => ({
  type: "dob",
  occasion: "birthday",
  label,
  day,
  month,
  year: null,
  alertMessage: `${label}'s birthday!`,
  ...more,
});
export const star = (label, tamilMonth, tamilStar, more = {}) => ({
  type: "tamil",
  label,
  tamilMonth,
  tamilStar,
  starRepeat: "second",
  alertMessage: `${label}'s star birthday!`,
  ...more,
});

export const button = (page, name) =>
  page.getByRole("button", { name, exact: true });

// The box or list that follows a label on the form.
export const field = (page, label) =>
  page
    .locator("label", { hasText: label })
    .locator("xpath=following-sibling::*[1]/descendant-or-self::*[self::input or self::select][1]");
export const dayBox = (page) => page.getByPlaceholder("Day", { exact: true });
export const monthBox = (page) =>
  page.locator("select", { has: page.locator("option", { hasText: "February" }) });
export const emailSwitch = (page, name = "Email me on the day") =>
  page.getByRole("switch", { name });

// One reminder in the list, found by its name.
export const card = (page, label) =>
  page
    .getByTitle("Edit")
    .locator("xpath=ancestor::div[3]")
    .filter({ has: page.getByText(label, { exact: true }) });

export async function openList(page) {
  await page.goto("/reminders/list");
  await expect(page.getByRole("heading", { name: "All Reminders" })).toBeVisible();
}

// For a bug that is reported but not fixed. Every other step of the test must
// pass; only this check must fail. Once the bug is fixed, the test fails and says
// so: then call the check directly instead.
export async function knownBug(check) {
  const stillThere = await check().then(
    () => false,
    () => true,
  );
  expect(stillThere, "This known bug is fixed. Remove knownBug().").toBe(true);
}

// Nothing may stick out sideways, on a phone or a computer.
export async function expectToFit(page) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(extra, "page is wider than the screen").toBeLessThanOrEqual(0);
}
