import {
  birthday,
  earlyBox,
  emailSwitch,
  expect,
  expectToFit,
  menuLink,
  test,
} from "./helpers.js";

const mainSwitch = (page) => emailSwitch(page, "Email reminders");
const NOTE = "Email reminders are off in Settings, so no emails will be sent.";

test("the main email switch is saved, and the form mentions it", async ({ page, person }) => {
  await page.goto("/settings");
  await expect(
    page.getByText(
      `One morning email with anything happening that day and the early reminders you chose, sent to ${person.email}.`,
      { exact: true },
    ),
  ).toBeVisible();
  await expect(mainSwitch(page)).toBeChecked();
  await expectToFit(page);
  await mainSwitch(page).click();
  await expect.poll(async () => (await person.profile()).notifyByEmail).toBe(false);
  await page.reload();
  await expect(mainSwitch(page)).not.toBeChecked();

  await page.goto("/reminders/add");
  await expect(page.getByText(NOTE)).toBeVisible();
  await expect(earlyBox(page)).toBeVisible();

  await page.goto("/settings");
  await mainSwitch(page).click();
  await expect.poll(async () => (await person.profile()).notifyByEmail).toBe(true);
  await page.goto("/reminders/add");
  await expect(emailSwitch(page)).toBeVisible();
  await expect(page.getByText(NOTE)).toHaveCount(0);
});

test("only reminders with email off are listed", async ({ page, person }) => {
  await page.goto("/settings");
  await expect(page.getByText(/^None\. To turn email off/)).toBeVisible();
  await person.has(
    birthday("Old", 15, 1),
    birthday("On", 16, 1, { emailMe: true }),
    birthday("Off", 17, 1, { emailMe: false }),
  );
  await page.reload();
  await expect(page.getByRole("listitem")).toHaveText(["Off"]);
});

test("Settings opens from the list, and the menu leads back to it", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await menuLink(page, "Reminders").click();
  await menuLink(page, "Settings").click();
  await expect(page).toHaveURL("/settings");
  await menuLink(page, "Reminders").click();
  await expect(page).toHaveURL("/reminders/list");
});
