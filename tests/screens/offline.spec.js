// Losing the connection, then getting it back.
import {
  CONNECTION,
  addLink,
  birthday,
  button,
  card,
  confirmDelete,
  dayBox,
  deleteButton,
  editButton,
  emailSwitch,
  expect,
  field,
  menuLink,
  openList,
  test,
} from "./helpers.js";

const LOAD_ERROR = "Couldn’t load your reminders";
const offline = (page, yes) => page.context().setOffline(yes);
// Long enough for a change left waiting to be sent by itself.
const waitForLateChanges = (page) => page.waitForTimeout(4_000);

async function fillForm(page, label) {
  await addLink(page).click();
  await field(page, "Name / Label").fill(label);
  await dayBox(page).fill("15");
  await emailSwitch(page).click();
}

async function expectFormKept(page, label) {
  await expect(field(page, "Name / Label")).toHaveValue(label);
  await expect(dayBox(page)).toHaveValue("15");
  await expect(emailSwitch(page)).not.toBeChecked();
}

test("the list and calendar show an error, never an empty list", async ({ page, person }) => {
  await person.has(birthday("Amma", 15, 1));
  await page.goto("/settings");
  await expect(emailSwitch(page, "Email reminders")).toBeVisible();
  await offline(page, true);
  await menuLink(page, "Reminders").click();
  await expect(page.getByText(LOAD_ERROR)).toBeVisible();
  await expect(page.getByText(/No reminders yet/)).toHaveCount(0);
  await offline(page, false);
  await button(page, "↻ Retry").click();
  await expect(card(page, "Amma")).toBeVisible();

  await offline(page, true);
  await menuLink(page, "Calendar").click();
  await expect(page.getByText(LOAD_ERROR)).toBeVisible();
  await offline(page, false);
  await button(page, "↻ Retry").click();
  await expect(page.getByText("Amma — in 4 days")).toBeVisible();
});

test("adding offline, then online, saves exactly one reminder", async ({ page, person }) => {
  await fillForm(page, "Amma");
  await offline(page, true);
  for (let tries = 0; tries < 2; tries++) {
    await button(page, "Save Reminder").click();
    await expect(button(page, "Saving…")).toBeVisible();
    await expect(page.getByText(`Could not save. ${CONNECTION}`)).toBeVisible();
    await expectFormKept(page, "Amma");
  }
  await offline(page, false);
  await waitForLateChanges(page);
  expect(await person.saved()).toEqual([]);

  await button(page, "Save Reminder").click();
  await expect(card(page, "Amma")).toHaveCount(1);
  await waitForLateChanges(page);
  const all = await person.saved();
  expect(all).toHaveLength(1);
  expect(all[0]).toMatchObject({ label: "Amma", emailMe: false });
});

test("a save whose answer was lost is not added twice", async ({ page, person }) => {
  await fillForm(page, "Amma");
  // The request reaches the database, but the page never hears back.
  const saves = /documents:commit/;
  await page.route(saves, async (route) => {
    await route.fetch();
    await route.abort("connectionreset");
  });
  await button(page, "Save Reminder").click();
  await expect(page.getByText(`Could not save. ${CONNECTION}`)).toBeVisible();
  expect(await person.saved()).toHaveLength(1);
  await page.unroute(saves);
  await field(page, "Name / Label").fill("Amma again");
  await button(page, "Save Reminder").click();
  await expect(card(page, "Amma again")).toHaveCount(1);
  expect((await person.saved()).map((r) => r.label)).toEqual(["Amma again"]);
});

test("editing offline keeps the changes, and saves them once online", async ({ page, person }) => {
  await person.has(birthday("Amma", 15, 1, { emailMe: false }));
  await openList(page);
  await editButton(page, "Amma").click();
  await field(page, "Name / Label").fill("Amma 62");
  await offline(page, true);
  await button(page, "Update Reminder").click();
  await expect(page.getByText(`Could not save. ${CONNECTION}`)).toBeVisible();
  await expectFormKept(page, "Amma 62");
  await offline(page, false);
  await waitForLateChanges(page);
  expect((await person.saved())[0].label).toBe("Amma");
  await button(page, "Update Reminder").click();
  await expect(card(page, "Amma 62")).toBeVisible();
  expect((await person.saved()).map((r) => r.label)).toEqual(["Amma 62"]);
});

test("deleting offline shows an error and keeps the reminder", async ({ page, person }) => {
  await person.has(birthday("Amma", 15, 1));
  await openList(page);
  const amma = card(page, "Amma");
  await deleteButton(page, "Amma").click();
  await offline(page, true);
  await confirmDelete(page).click();
  await expect(button(page, "Deleting…")).toBeDisabled();
  await expect(amma).toContainText(`Could not delete. ${CONNECTION}`);
  await offline(page, false);
  await waitForLateChanges(page);
  expect(await person.saved()).toHaveLength(1);
  await confirmDelete(page).click();
  await expect(page.getByText(/^No reminders yet/)).toBeVisible();
  expect(await person.saved()).toEqual([]);
});

test("the main email switch goes back when it can't be saved", async ({ page, person }) => {
  await page.goto("/settings");
  const main = emailSwitch(page, "Email reminders");
  await expect(main).toBeChecked();
  await offline(page, true);
  await main.click();
  await expect(page.getByText(`Could not save. ${CONNECTION}`)).toBeVisible();
  await expect(main).toBeChecked();
  await offline(page, false);
  await waitForLateChanges(page);
  expect((await person.profile()).notifyByEmail).toBe(true);
  await main.click();
  await expect.poll(async () => (await person.profile()).notifyByEmail).toBe(false);
});
