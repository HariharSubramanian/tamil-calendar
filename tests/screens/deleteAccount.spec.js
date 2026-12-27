import { FIRESTORE_PORT } from "../support/demoProject.js";
import {
  accountExists,
  deleteAccountElsewhere,
  readDocument,
} from "../support/emulators.js";
import {
  birthday,
  button,
  card,
  expect,
  expectToFit,
  field,
  menuLink,
  openList,
  signIn,
  test,
} from "./helpers.js";

const FAILED =
  "Could not finish deleting. Please check your connection and try again.";
const DELETED =
  "Your account and reminders are deleted. If you sign in again, you will start with an empty account.";
const dialog = (page) => page.getByRole("dialog");
const deletions = /accounts:delete/;
const DATABASE = new RegExp(`127.0.0.1:${FIRESTORE_PORT}`);

// What the Google window will answer.
const answer = (page, google) =>
  page.evaluate((g) => (window.googleAnswer = g), google);
const rightAccount = ({ email }) => ({
  sub: email.split("@")[0],
  email,
  name: "Meena",
  email_verified: true,
});

async function openWarning(page) {
  await page.goto("/settings");
  await expect(page.getByRole("switch")).toBeVisible();
  await button(page, "Delete my account").click();
  await expect(dialog(page)).toBeVisible();
}

const confirm = (page) => button(page, "Sign in and delete").click();

async function expectNothingDeleted(person) {
  expect(await person.profile()).not.toBeNull();
  expect(await person.saved()).toHaveLength(1);
  expect(await accountExists(person.uid)).toBe(true);
}

async function expectAllDeleted(page, person) {
  await expect(page.getByText(DELETED)).toBeVisible();
  await expect(page).toHaveURL("/");
  expect(await person.profile()).toBeNull();
  expect(await person.saved()).toEqual([]);
  expect(await accountExists(person.uid)).toBe(false);
}

test.beforeEach(async ({ person }) => {
  await person.has(birthday("Amma", 15, 1));
});

test("the warning is complete, and cancelling deletes nothing", async ({ page, person }) => {
  await openWarning(page);
  await expect(dialog(page)).toContainText(
    `Delete your account?This deletes the account ${person.email} and all your reminders. Reminder emails will stop. This can’t be undone. Note down any dates you need first. To confirm, sign in with Google again.`,
  );
  await expectToFit(page);
  await expect(button(page, "Cancel")).toBeFocused();
  await button(page, "Cancel").click();
  await expect(dialog(page)).toBeHidden();
  await button(page, "Delete my account").click();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await button(page, "Delete my account").click(); // opens again after Esc
  await expect(dialog(page)).toBeVisible();
  await expectNothingDeleted(person);
});

test("after deleting, everything is gone and signing in starts empty", async ({ page, person }) => {
  await openWarning(page);
  await answer(page, rightAccount(person));
  await confirm(page);
  await expectAllDeleted(page, person);
  const again = await signIn(page, person.email.split("@")[0]);
  expect(again.uid).not.toBe(person.uid);
  await openList(page);
  await expect(page.getByText(/^No reminders yet/)).toBeVisible();
  await menuLink(page, "Settings").click();
  await button(page, "Sign out").click();
  await expect(button(page, "Sign in with Google")).toBeVisible();
  await expect(page.getByText(DELETED)).toHaveCount(0);
});

test("a different account or a closed window deletes nothing", async ({ page, person }) => {
  await openWarning(page);
  const other = `other-${person.uid}`;
  await answer(page, rightAccount({ email: `${other}@example.com` }));
  await confirm(page);
  await expect(page.getByRole("alert")).toHaveText(
    `That is a different Google account. Nothing was deleted. Please choose ${person.email}.`,
  );
  await answer(page, { error: "auth/popup-closed-by-user" });
  await confirm(page);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(button(page, "Sign in and delete")).toBeVisible();
  await answer(page, { error: "auth/popup-blocked" });
  await confirm(page);
  await expect(page.getByRole("alert")).toContainText("Nothing was deleted.");
  await expectNothingDeleted(person);
});

test("offline shows an error, and trying again finishes", async ({ page, person }) => {
  await openWarning(page);
  await answer(page, rightAccount(person));
  // The connection drops just after Google has answered.
  await page.route(/accounts:lookup/, async (route) => {
    const response = await route.fetch(); // the whole answer has arrived
    await page.context().setOffline(true);
    await route.fulfill({ response });
  });
  await confirm(page);
  await expect(page.getByRole("alert")).toHaveText(FAILED);
  await expectNothingDeleted(person);
  await page.unroute(/accounts:lookup/);
  await button(page, "Try again").click(); // still offline
  await expect(page.getByRole("alert")).toHaveText(FAILED);
  await page.context().setOffline(false);
  await answer(page, { error: "Google must not be asked again" });
  await button(page, "Try again").click();
  await expectAllDeleted(page, person);
});

test("when Google wants a newer sign-in, the user signs in again", async ({ page, person }) => {
  await openWarning(page);
  await answer(page, rightAccount(person));
  await page.route(deletions, (route) =>
    route.fulfill({
      status: 400,
      json: { error: { code: 400, message: "CREDENTIAL_TOO_OLD_LOGIN_AGAIN" } },
    }),
  );
  await confirm(page);
  await expect(page.getByRole("alert")).toHaveText(
    "To finish deleting, please sign in with Google again.",
  );
  expect(await accountExists(person.uid)).toBe(true);
  await page.unroute(deletions);
  await confirm(page);
  await expectAllDeleted(page, person);
});

test("when only the last answer is lost, trying again counts as deleted", async ({ page, person }) => {
  await openWarning(page);
  await answer(page, rightAccount(person));
  await page.route(deletions, async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  });
  await confirm(page);
  await expect(page.getByRole("alert")).toHaveText(FAILED);
  await page.unroute(deletions);
  await button(page, "Try again").click();
  await expectAllDeleted(page, person);
});

test("deleting works even when Settings can't load", async ({ page, person }) => {
  await page.route(DATABASE, (route) => route.abort());
  await page.goto("/settings");
  await expect(page.getByText(/^Could not load your settings/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Your privacy" })).toBeVisible();
  await page.unroute(DATABASE);
  await button(page, "Delete my account").click();
  await answer(page, rightAccount(person));
  await confirm(page);
  await expectAllDeleted(page, person);
});

test("another tab opened during the deletion brings nothing back", async ({ page, person }) => {
  const other = await page.context().newPage();
  await other.goto("/reminders/add"); // open before the deletion
  await field(other, "Name / Label").fill("Late");
  await other.getByPlaceholder("Day", { exact: true }).fill("15");

  await openWarning(page);
  await answer(page, rightAccount(person));
  // Stop just before the account goes. Everything else is already deleted.
  let goOn;
  await page.route(deletions, async (route) => {
    await new Promise((resolve) => (goOn = resolve));
    await route.continue();
  });
  await confirm(page);
  await expect.poll(() => Boolean(goOn)).toBe(true);
  expect(await person.profile()).toBeNull();

  const third = await page.context().newPage();
  await third.goto("/calendar"); // would create a new profile
  await button(other, "Save Reminder").click(); // would save a new reminder
  await expect(button(other, "Saving…")).toBeVisible();
  await expect(menuLink(third, "Reminders")).toBeVisible();
  await page.waitForTimeout(2_000);
  goOn();

  await expect(page.getByText(DELETED)).toBeVisible();
  for (const tab of [other, third]) {
    await expect(button(tab, "Sign in with Google")).toBeVisible();
  }
  await page.waitForTimeout(2_000);
  await expectAllDeleted(page, person);
});

test("a tab left open after the account was deleted elsewhere is signed out", async ({ page, person }) => {
  await openList(page);
  await expect(card(page, "Amma")).toBeVisible();
  await deleteAccountElsewhere(person.uid);
  await page.reload();
  await expect(button(page, "Sign in with Google")).toBeVisible();
  expect(await readDocument(`users/${person.uid}`)).not.toBeNull(); // untouched
});
