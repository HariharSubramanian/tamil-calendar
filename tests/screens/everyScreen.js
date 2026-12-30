// Every screen of the app, and how to open it. `has`: the reminders saved first.
// Screens without `has` are for somebody who is not signed in.
import { FIRESTORE_PORT } from "../support/demoProject.js";
import {
  birthday,
  button,
  dateBox,
  deleteButton,
  earlyBox,
  emailSwitch,
  expect,
  field,
  hidden,
  openList,
  PHONE,
  signIn,
  star,
  wish,
  wishBox,
  wishRow,
  wishSwitch,
} from "./helpers.js";

export const LONG =
  "Venkatasubramaniaswamy Balasubrahmanyan Thiruvenkatanathan's grandson";
export const ONE_WORD =
  "Aaaaaaaaaabbbbbbbbbbccccccccccddddddddddeeeeeeeeeeffffffffff";
export const TAMIL =
  "கோயம்புத்தூர் பெரியம்மாவின் மூத்த மகள் காமாட்சியின் அறுபதாம் பிறந்தநாள் விழா";

export const busyDay = [
  birthday(LONG, 15, 1, { year: 1965, emailMe: false }),
  birthday(TAMIL, 15, 1, { alertMessage: TAMIL }),
  birthday(ONE_WORD, 15, 1, { alertMessage: ONE_WORD }),
  birthday("Amma", 15, 1),
  birthday("Appa", 15, 1),
  star("Paati", "Thai", "Swathi"),
  birthday("New year", 5, 1),
  birthday("Today", 11, 1),
];

// Today is 11 January. 500 characters is the longest wish.
const LONG_WISH = `${TAMIL}\n${ONE_WORD}${ONE_WORD}\n${LONG} `.repeat(9).slice(0, 500);
const byNumber = { by: "whatsapp", phone: PHONE };
const bySms = { by: "sms", phone: PHONE };
export const manyWishes = [
  birthday(LONG, 12, 1, wish(LONG_WISH, byNumber)),
  birthday(TAMIL, 11, 1, wish(LONG_WISH)),
  birthday(ONE_WORD, 9, 1, wish(LONG_WISH, bySms)),
  birthday("Amma", 10, 1, { ...wish(), wishDoneFor: "2027-01-10" }),
  birthday("Appa", 15, 1),
];

// `has` can also be a function, because a hidden wish belongs to its user.
const hiddenWish = async ({ uid }) => [
  birthday("Amma", 11, 1, await hidden(uid, "r0", LONG_WISH, byNumber)),
];
const NOT_OPEN = "Could not open your wish. Please check your connection and try again.";
const DATABASE = new RegExp(`127.0.0.1:${FIRESTORE_PORT}`);
const text = (page, words) => expect(page.getByText(words)).toBeVisible();

async function openSettings(page) {
  await page.goto("/settings");
  await expect(emailSwitch(page, "Email reminders")).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
}
async function openDeleteDialog(page) {
  await openSettings(page);
  await button(page, "Delete my account").click();
  await expect(page.getByRole("dialog")).toBeVisible();
}
async function openWish(page, id, date) {
  await page.goto(`/reminders/wish/${id}?for=2027-01-${date}`);
  await expect(page.getByLabel("Your wish")).toBeVisible();
}
async function openForm(page) {
  await page.goto("/reminders/add");
  await expect(button(page, "Save Reminder")).toBeVisible();
}

export const SCREENS = [
  {
    name: "sign-in",
    async open(page) {
      await page.goto("/");
      await expect(button(page, "Sign in with Google")).toBeVisible();
    },
  },
  {
    name: "sign-in-failed",
    async open(page) {
      await page.goto("/");
      await page.evaluate(() => (window.open = () => null));
      await page
        .context()
        .route("https://apis.google.com/**", (route) => route.abort());
      await button(page, "Sign in with Google").click();
      await text(page, "Sign-in failed. Please check your connection and try again.");
    },
  },
  {
    name: "account-deleted",
    async open(page) {
      const id = `gone-${Date.now()}-${Math.random()}`;
      const { email } = await signIn(page, id);
      await openDeleteDialog(page);
      await page.evaluate((g) => (window.googleAnswer = g), {
        sub: id,
        email,
        email_verified: true,
      });
      await button(page, "Sign in and delete").click();
      await text(page, /^Your account and reminders are deleted/);
    },
  },
  {
    name: "privacy",
    async open(page) {
      await page.goto("/privacy");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    },
  },
  {
    name: "calendar",
    has: busyDay,
    async open(page) {
      await page.goto("/calendar");
      await dateBox(page, 15).click();
      await expect(
        page.locator(".calendar-day").getByText("Friday, 15 January 2027"),
      ).toBeVisible();
    },
  },
  {
    name: "calendar-empty",
    has: [],
    async open(page) {
      await page.goto("/calendar");
      await text(page, "No reminders on this day.");
    },
  },
  {
    name: "calendar-failed",
    has: [],
    async open(page) {
      await page.route(DATABASE, (route) => route.abort());
      await page.goto("/calendar");
      await text(page, "Couldn’t load your reminders");
    },
  },
  {
    name: "loading",
    has: [],
    async open(page) {
      await page.route(/accounts:lookup/, () => {}); // never answered
      await page.goto("/calendar");
      await text(page, "Loading…");
      // Held still: turning, the empty corners of the ring stick out of its box.
      await page.addStyleTag({ content: "svg { animation: none !important }" });
    },
  },
  {
    name: "list",
    has: busyDay,
    open: openList,
  },
  {
    name: "list-empty",
    has: [],
    async open(page) {
      await openList(page);
      await text(page, /^No reminders yet/);
    },
  },
  {
    name: "list-delete",
    has: busyDay,
    async open(page) {
      await openList(page);
      await deleteButton(page, LONG).click();
      await text(page, /can’t be undone/);
    },
  },
  {
    name: "list-delete-failed",
    has: busyDay,
    async open(page) {
      await openList(page);
      await deleteButton(page, "Amma").click();
      await page.context().setOffline(true);
      await button(page, "Delete").click();
      await text(page, /^Could not delete/);
    },
  },
  {
    name: "form",
    has: [],
    async open(page) {
      await openForm(page);
      await button(page, "Save Reminder").click();
      await text(page, "Please enter a label / name.");
    },
  },
  {
    name: "form-wish",
    has: [],
    async open(page) {
      await openForm(page);
      await field(page, "Name / Label").fill("Amma");
      await field(page, "Day (required)").fill("15");
      await wishSwitch(page).click();
      await button(page, "SMS").click();
      await button(page, "Save Reminder").click();
      await text(page, "Please enter a phone number for SMS.");
      await text(page, "Please write your wish.");
    },
  },
  {
    name: "form-wish-filled",
    has: manyWishes,
    async open(page) {
      await page.goto("/reminders/add?edit=r0");
      await text(page, "0 characters left");
    },
  },
  {
    name: "form-wish-loading",
    has: hiddenWish,
    async open(page, keys) {
      keys.instead = new Promise(() => {}); // never answered
      await page.goto("/reminders/add?edit=r0");
      await text(page, "Loading your wish…");
    },
  },
  {
    name: "form-wish-not-open",
    has: hiddenWish,
    async open(page, keys) {
      keys.instead = "fail";
      await page.goto("/reminders/add?edit=r0");
      await text(page, NOT_OPEN);
    },
  },
  {
    name: "form-wish-not-saved",
    has: [],
    async open(page, keys) {
      keys.instead = "fail";
      await openForm(page);
      await field(page, "Name / Label").fill("Amma");
      await field(page, "Day (required)").fill("15");
      await wishSwitch(page).click();
      await page.getByLabel("Your wish (required)").fill("Hi");
      await button(page, "Save Reminder").click();
      await text(page, /^Could not save your wish\./);
    },
  },
  {
    name: "wish-not-open",
    has: hiddenWish,
    async open(page, keys) {
      keys.instead = "fail";
      await page.goto("/reminders/wish/r0?for=2027-01-11");
      await text(page, NOT_OPEN);
    },
  },
  {
    name: "calendar-wishes",
    has: manyWishes,
    async open(page) {
      await page.goto("/calendar");
      await expect(wishBox(page).getByRole("listitem")).toHaveCount(3);
    },
  },
  {
    name: "list-wishes",
    has: manyWishes,
    async open(page) {
      await openList(page);
      await page.context().setOffline(true);
      await wishRow(page, "Amma").getByRole("button").click();
      await expect(wishRow(page, "Amma")).toContainText("Could not save.");
    },
  },
  {
    name: "wish-tomorrow",
    has: manyWishes,
    async open(page) {
      await page.addInitScript(() => {
        navigator.clipboard.writeText = () => Promise.reject(new Error("blocked"));
      });
      await openWish(page, "r0", 12);
      await button(page, "Copy wish").click();
      await text(page, /^Could not copy/);
    },
  },
  {
    name: "wish-no-number",
    has: manyWishes,
    async open(page) {
      await openWish(page, "r1", 11);
      await page.context().setOffline(true);
      await button(page, "Yes, I’ve sent it").click();
      await text(page, /^Could not save/);
    },
  },
  {
    name: "wish-sms",
    has: manyWishes,
    open: (page) => openWish(page, "r2", "09"),
  },
  {
    name: "wish-sent",
    has: manyWishes,
    async open(page) {
      await openWish(page, "r3", 10);
      await text(page, "You marked this as sent.");
    },
  },
  {
    name: "wish-gone",
    has: [],
    async open(page) {
      await page.goto("/reminders/wish/nothing?for=2027-01-11");
      await text(page, "This reminder no longer exists.");
    },
  },
  {
    name: "wish-failed",
    has: [],
    async open(page) {
      await page.route(DATABASE, (route) => route.abort());
      await page.goto("/reminders/wish/r0?for=2027-01-11");
      await text(page, /^Could not load this wish/);
    },
  },
  {
    name: "form-star",
    has: [],
    async open(page) {
      await openForm(page);
      await button(page, "Tamil (Star) Birthday").click();
      await field(page, "Name / Label").fill("Paati");
    },
  },
  {
    name: "form-early",
    has: [],
    async open(page) {
      await openForm(page);
      await field(page, "Day (required)").fill("12");
      await earlyBox(page).selectOption("1 week before");
      await text(page, /^It’s too late for an early email this time/);
    },
  },
  {
    name: "form-edit",
    has: busyDay,
    async open(page) {
      await page.goto("/reminders/add?edit=r0");
      await expect(button(page, "Update Reminder")).toBeVisible();
    },
  },
  {
    name: "form-failed",
    has: [],
    async open(page) {
      await page.goto("/reminders/add?edit=nothing");
      await text(page, /^Reminder not found/);
    },
  },
  {
    name: "settings",
    has: busyDay,
    open: openSettings,
  },
  {
    name: "settings-failed",
    has: [],
    async open(page) {
      await page.route(DATABASE, (route) => route.abort());
      await page.goto("/settings");
      await text(page, /^Could not load your settings/);
    },
  },
  {
    name: "account-delete",
    has: [],
    async open(page) {
      await openDeleteDialog(page);
      await page.evaluate(
        () => (window.googleAnswer = { error: "auth/popup-blocked" }),
      );
      await button(page, "Sign in and delete").click();
      await text(page, /Your browser blocked the Google window/);
    },
  },
];
