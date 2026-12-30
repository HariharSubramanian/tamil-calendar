// Shared by every screen test: a fixed date, a blocked internet, the real font, a
// new user for each test, and short names for things on the pages.
import { readFile } from "node:fs/promises";
import process from "node:process";
import { test as base, expect } from "@playwright/test";
import {
  readCollection,
  readDocument,
  writeDocument,
} from "../support/emulators.js";
import { answerWithKey, lock } from "../support/wishKeys.js";

export { expect };
export const TODAY = "2027-01-11T10:00:00+05:30"; // a Monday
export const CONNECTION = "Please check your connection and try again.";

const isLocal = (url) => ["127.0.0.1", "localhost"].includes(url.hostname);
// Requests the live app makes too: the script for the Google window
// (loaded ahead of time on phones), and the small picture Firestore asks for to
// find out if there is any internet.
const isExpected = (url) =>
  url.href.startsWith("https://apis.google.com/js/api.js") ||
  url.href.startsWith("https://www.google.com/images/cleardot.gif");
// The live app's font, kept in ./font, because it is wider than the fallback.
// `latin`, `latin-ext` and `tamil` are the parts that Google Fonts sends.
const isFont = (url) => /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
const fontFile = (name) => readFile(new URL(`./font/${name}`, import.meta.url));
async function sendFont(route) {
  const url = new URL(route.request().url());
  const isStyle = url.hostname === "fonts.googleapis.com";
  await route.fulfill({
    contentType: isStyle ? "text/css" : "font/woff2",
    headers: { "Access-Control-Allow-Origin": "*" },
    body: await fontFile(isStyle ? "font.css" : url.pathname.slice(1)),
  });
}
// The function getMyKey, which the emulators don't have.
const GET_MY_KEY = "https://asia-south1-demo-ninaivootal.cloudfunctions.net/getMyKey";
let people = 0;

export const test = base.extend({
  // Answers getMyKey, with a key made by the real functions/wishKeys.js. A test can change:
  //   hide      whether hiding is on. Off, as it is until the setting says otherwise
  //   instead   "fail", "offline", or a promise to wait for before answering
  // `calls` has the text of every request.
  keys: async ({ context }, run) => {
    const keys = { hide: false, instead: null, calls: [] };
    await context.route(GET_MY_KEY, async (route) => {
      const request = route.request();
      keys.calls.push(request.postData());
      if (keys.instead === "offline") return route.abort("internetdisconnected");
      if (keys.instead instanceof Promise) await keys.instead;
      const { status, body } =
        keys.instead === "fail"
          ? { status: 503, body: { error: { status: "UNAVAILABLE", message: "Please try again later." } } }
          : answerWithKey(request.headers().authorization, keys.hide);
      await route
        .fulfill({ status, json: body, headers: { "Access-Control-Allow-Origin": "*" } })
        .catch(() => {}); // the page has been closed
    });
    await run(keys);
  },

  // Every request to the internet is stopped, and an unexpected one fails the
  // test.
  page: async ({ page, context, keys }, run) => {
    const outside = [];
    const crashes = [];
    await context.route(
      (url) => /^https?:$/.test(url.protocol) && !isLocal(url) && url.href !== GET_MY_KEY,
      (route) => {
        const url = new URL(route.request().url());
        if (!isExpected(url)) outside.push(url.href);
        return route.abort();
      },
    );
    await context.route(isFont, sendFont); // tried before the rule above
    page.on("pageerror", (error) => crashes.push(error.message));
    await page.clock.setFixedTime(TODAY);
    await run(page);
    expect(outside, "requests to the internet").toEqual([]);
    expect(crashes, "errors in the page").toEqual([]);
    for (const call of keys.calls) expect(call, "getMyKey is told nothing").toBe('{"data":null}');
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
  await expect(menuLink(page, "Reminders")).toBeVisible();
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

// A wish on a reminder. The numbers belong to nobody: 07700 900... is kept free for
// films and tests in the United Kingdom.
export const PHONE = "+447700900123";
export const wish = (text = "Happy birthday!", more = {}) => ({
  wish: { by: "whatsapp", phone: null, text, ...more },
});
// The same wish as the app saves it when hiding is on, for reminder `r0` and so on.
export const hidden = async (uid, id, text, more) => ({
  wish: null,
  wishHidden: await lock(uid, id, wish(text, more).wish),
});
export const wishBox = (page) => page.getByRole("region", { name: "Wishes to send" });
export const wishRow = (page, label) =>
  wishBox(page)
    .getByRole("listitem")
    .filter({ has: page.getByText(label, { exact: true }) });
// Types a text that ends in half an emoji. Made in the page, because Playwright
// would repair it on the way.
export const fillBroken = (box, text) =>
  box.evaluate((e, whole) => {
    const { set } = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
    set.call(e, `${whole}\uD83C`);
    e.dispatchEvent(new Event("input", { bubbles: true }));
  }, text);
export const wishSwitch = (page) => emailSwitch(page, "Save a wish to send");

// One date of the month on screen, found by its full name for a screen reader.
export const dateBox = (page, number) =>
  page.getByRole("button", { name: new RegExp(`^[A-Z][a-z]+, ${number} [A-Z]`) });

export const button = (page, name) =>
  page.getByRole("button", { name, exact: true });

// One of the three links in the menu. "+ Add" is a link too: in the menu on a
// laptop, and on the page on a phone. Only one of the two is ever shown.
export const menuLink = (page, name) =>
  page.getByRole("navigation", { name: "Menu" }).getByRole("link", { name, exact: true });
export const addLink = (page) => page.getByRole("link", { name: "+ Add", exact: true });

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

export const earlyBox = (page) => page.getByLabel("Also email me early");

// One reminder in the list, found by its name.
export const card = (page, label) =>
  page
    .getByRole("listitem")
    .filter({ has: page.getByText(label, { exact: true }) });
// The buttons on a card. Their full names are "Edit Amma" and "Delete Amma"; the
// button that confirms the deletion is just "Delete".
export const editButton = (page, label) => button(page, `Edit ${label}`);
export const deleteButton = (page, label) => button(page, `Delete ${label}`);
export const confirmDelete = (page) => button(page, "Delete");

export async function openList(page) {
  await page.goto("/reminders/list");
  await expect(page.getByRole("heading", { name: "Reminders", exact: true })).toBeVisible();
}

// Real touches, sent through Chromium itself.
// `fingers`: for each finger, where it goes: [[x, y], [x, y]].
export async function drag(page, ...fingers) {
  const cdp = await page.context().newCDPSession(page);
  const at = (part) =>
    fingers.map(([[x1, y1], [x2, y2]], id) => ({
      id,
      x: x1 + (x2 - x1) * part,
      y: y1 + (y2 - y1) * part,
    }));
  const send = (type, touchPoints) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", at(0));
  for (let i = 1; i <= 8; i++) await send("touchMove", at(i / 8));
  await send("touchEnd", []);
  await cdp.detach();
}

// Nothing may stick out sideways, on a phone or a computer.
export async function expectToFit(page) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(extra, "page is wider than the screen").toBeLessThanOrEqual(0);
}
