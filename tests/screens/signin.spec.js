import {
  birthday,
  button,
  card,
  expect,
  expectToFit,
  menuLink,
  openList,
  signIn,
  test,
} from "./helpers.js";
import {
  answerGoogle,
  block,
  closeGoogle,
  expectEnded,
  openGoogle,
  replaceGoogle,
} from "./fakeGoogle.js";

const BLOCKED = "Your browser blocked the Google window. Please allow pop-ups and try again.";
const FAILED = "Sign-in failed. Please check your connection and try again.";

test("the sign-in page explains the app in both languages", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Never miss a birthday" })).toBeVisible();
  await expect(page.getByText("நினைவூட்டல்கள்", { exact: true })).toBeVisible();
  await expect(page.getByText("Tamil star birthdays", { exact: true })).toBeVisible();
  await expect(page.getByText("நட்சத்திரப் பிறந்தநாள்", { exact: true })).toBeVisible();
  await expect(button(page, "Sign in with Google")).toBeEnabled();
  await expectToFit(page);
});

test("every page needs sign-in", async ({ page }) => {
  for (const path of ["/calendar", "/reminders/list", "/reminders/add", "/settings", "/nothing"]) {
    await page.goto(path);
    await expect(button(page, "Sign in with Google")).toBeVisible();
    await expect(page).toHaveURL("/");
  }
});

// The email address is only in Settings.
async function expectSignedInAs(page, { email }) {
  await menuLink(page, "Settings").click();
  await expect(page.getByText(`sent to ${email}`)).toBeVisible();
}

test("a failed sign-in shows a message", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => (window.open = () => null)); // the window is blocked
  await page.context().route("https://apis.google.com/**", (route) => route.abort());
  await button(page, "Sign in with Google").click();
  await expect(page.getByRole("alert")).toHaveText(FAILED);
});

test("the button signs in, and opens the calendar", async ({ page }, testInfo) => {
  await replaceGoogle(page);
  await page.goto("/");
  await openGoogle(page);
  const id = `button-${testInfo.project.name}-${Date.now()}`;
  const email = `${id}@example.com`;
  await answerGoogle(page, { sub: id, email, name: "Meena", email_verified: true });
  await expect(page).toHaveURL("/calendar");
  await expectSignedInAs(page, { email });
});

// Shows an error, then presses the button again: the old error goes away at once, while
// the new Google window is still open.
async function openGoogleAfterAnError(page) {
  await replaceGoogle(page);
  await page.goto("/");
  await block(page, true);
  await button(page, "Sign in with Google").click();
  await expect(page.getByRole("alert")).toHaveText(BLOCKED);
  await block(page, false);
  const number = await openGoogle(page);
  await expect(page.getByRole("alert")).toBeEmpty();
  return number;
}

test("a blocked window is explained, and the message goes when trying again", async ({ page }) => {
  await openGoogleAfterAnError(page);
});

test("closing the Google window shows nothing", async ({ page }) => {
  const number = await openGoogleAfterAnError(page);
  await closeGoogle(page);
  await expectEnded(page, number); // Firebase waits 8 seconds
  await expect(page.getByRole("alert")).toBeEmpty();
});

test("saying no in the Google window shows nothing", async ({ page }) => {
  const number = await openGoogleAfterAnError(page);
  await answerGoogle(page, { error: "auth/user-cancelled" });
  await expectEnded(page, number);
  await expect(page.getByRole("alert")).toBeEmpty();
});

test("pressing the button twice shows nothing", async ({ page }) => {
  const first = await openGoogleAfterAnError(page);
  await openGoogle(page);
  await expectEnded(page, first); // auth/cancelled-popup-request
  await expect(page.getByRole("alert")).toBeEmpty();
});

test("any other error has a plain message, and the real one is in the console", async ({ page }) => {
  const logged = [];
  page.on("console", (message) => message.type() === "error" && logged.push(message.text()));
  await openGoogleAfterAnError(page);
  expect(logged.join()).not.toContain("auth/");
  await answerGoogle(page, { error: "auth/user-disabled" });
  await expect(page.getByRole("alert")).toHaveText(FAILED);
  await expect.poll(() => logged.join()).toContain("auth/user-disabled");
});

test("signing in opens the calendar and creates the profile", async ({ page, person }) => {
  await expect(page).toHaveURL("/calendar");
  await expectSignedInAs(page, person);
  const profile = await person.profile();
  expect(profile).not.toHaveProperty("email");
  expect(profile).not.toHaveProperty("displayName");
  expect(profile).toMatchObject({
    notifyByEmail: true,
    // Browsers use either name for Indian time.
    timezone: expect.stringMatching(/^Asia\/(Kolkata|Calcutta)$/),
  });
});

test("the user stays signed in after a reload", async ({ page, person }) => {
  await page.reload();
  await expectSignedInAs(page, person);
});

for (const path of ["/calendar", "/reminders/list", "/reminders/add", "/settings"]) {
  test(`signing out works from ${path}`, async ({ page, person }) => {
    expect(person.uid).toBeTruthy();
    await page.goto(path);
    // Phones have no menu on the form.
    if (path === "/reminders/add") await button(page, "✕ Close").click();
    await menuLink(page, "Settings").click();
    await button(page, "Sign out").click();
    await expect(button(page, "Sign in with Google")).toBeVisible();
    await page.goto("/reminders/list");
    await expect(page).toHaveURL("/");
  });
}

test("the next person to sign in doesn't see the last one's reminders", async ({ page, person }) => {
  await person.has(birthday("Private", 15, 1));
  await openList(page);
  await expect(card(page, "Private")).toBeVisible();
  await menuLink(page, "Settings").click();
  await button(page, "Sign out").click();
  await expect(button(page, "Sign in with Google")).toBeVisible();
  const next = await signIn(page, `next-${person.uid}`);
  await expect(page.getByText("January 2027", { exact: true })).toBeVisible();
  await expect(page.getByText("Private")).toHaveCount(0);
  await expectSignedInAs(page, next);
  await openList(page);
  await expect(page.getByText(/^No reminders yet/)).toBeVisible();
});
