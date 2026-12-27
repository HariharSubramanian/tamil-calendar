// iOS 15 and Chrome before 103 have locks, but not AbortSignal.timeout.
import { accountExists } from "../support/emulators.js";
import { button, dayBox, expect, field, signIn, test } from "./helpers.js";

test("saving and deleting work without AbortSignal.timeout", async ({ page }, testInfo) => {
  await page.addInitScript(() => delete AbortSignal.timeout);
  const id = `older-${testInfo.project.name}-${Date.now()}`;
  const person = await signIn(page, id); // waits for the new profile
  expect(
    await page.evaluate(() => [typeof AbortSignal.timeout, typeof navigator.locks]),
  ).toEqual(["undefined", "object"]);

  await page.goto("/reminders/add");
  await field(page, "Name / Label").fill("Amma");
  await dayBox(page).fill("15");
  await button(page, "Save Reminder").click();
  await expect.poll(async () => (await person.saved()).length).toBe(1);

  await page.goto("/settings");
  await button(page, "Delete my account").click();
  await page.evaluate((g) => (window.googleAnswer = g), {
    sub: id,
    email: person.email,
    email_verified: true,
  });
  await button(page, "Sign in and delete").click();
  await expect(page.getByText(/^Your account and reminders are deleted/)).toBeVisible();
  expect(await person.saved()).toEqual([]);
  expect(await person.profile()).toBeNull();
  expect(await accountExists(person.uid)).toBe(false);
});
