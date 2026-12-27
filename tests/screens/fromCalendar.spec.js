// Adding and editing from a day of the calendar, and coming back to it.
import { deleteDocument } from "../support/emulators.js";
import {
  addLink,
  birthday,
  button,
  card,
  dateBox,
  dayBox,
  editButton,
  expect,
  field,
  menuLink,
  monthBox,
  openList,
  star,
  test,
} from "./helpers.js";
import { expectGoodPage } from "./goodPage.js";

const SIZES = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 900, height: 700 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1280, height: 672 },
  { width: 1366, height: 625 },
  { width: 1440, height: 780 },
  { width: 1536, height: 730 },
];
const ADD = "Add a reminder for this date";
const panel = (page) => page.locator(".calendar-day");
const showsDay = (page, text) => expect(panel(page).getByText(text)).toBeVisible();
const nameBox = (page) => field(page, "Name / Label");

// Two months from today, so "the same date" can't be today by accident.
async function openMarch(page, number) {
  await page.goto("/calendar");
  for (let i = 0; i < 2; i++) await button(page, "›").click();
  await dateBox(page, number).click();
}

for (const size of SIZES) {
  test(`at ${size.width}x${size.height}, a reminder is added to a day and edited from it`, async ({ page, person }) => {
    await page.setViewportSize(size);
    await person.has(birthday("Appa", 21, 3));
    await openMarch(page, 20);
    // Under "No reminders on this day."
    const none = await panel(page).getByText("No reminders on this day.").boundingBox();
    expect((await button(page, ADD).boundingBox()).y).toBeGreaterThanOrEqual(none.y + none.height);
    await expectGoodPage(page);

    await button(page, ADD).click();
    await expect(page.getByRole("heading", { name: "Add a Reminder" })).toBeVisible();
    await expect(dayBox(page)).toHaveValue("20");
    await expect(monthBox(page)).toHaveValue("3");
    await expect(field(page, "Birth Year")).toHaveValue("");
    await expect(nameBox(page)).toHaveValue("");
    await nameBox(page).fill("Amma");
    await button(page, "Save Reminder").click();
    await showsDay(page, "Saturday, 20 March 2027");
    await showsDay(page, "Amma's birthday!");

    // Edit is beside the reminder, and Add is under it.
    const text = await panel(page).getByText("Amma", { exact: true }).boundingBox();
    const edit = await editButton(page, "Amma").boundingBox();
    const add = await button(page, ADD).boundingBox();
    expect(edit.x).toBeGreaterThanOrEqual(text.x + text.width);
    expect(Math.abs(edit.y - text.y)).toBeLessThan(10);
    expect(add.y).toBeGreaterThanOrEqual(edit.y + edit.height);
    await expect(editButton(page, "Amma")).toHaveText("Edit");
    await expectGoodPage(page);

    await editButton(page, "Amma").click();
    await expect(nameBox(page)).toHaveValue("Amma");
    await nameBox(page).fill("Amma 60");
    await button(page, "Update Reminder").click();
    await showsDay(page, "Saturday, 20 March 2027");
    await showsDay(page, "Amma 60's birthday!");
    expect((await person.saved()).map((r) => r.label).sort()).toEqual(["Amma 60", "Appa"]);
  });
}

test("Close and the browser's Back return to the same date", async ({ page, person }) => {
  await person.has(birthday("Amma", 20, 3));
  await openMarch(page, 20);
  const leave = [
    () => button(page, "✕ Close").click(),
    () => page.goBack(),
    // Twice, as an impatient person would: still only one step back.
    () => button(page, "✕ Close").dblclick(),
    async () => {
      await page.reload();
      await button(page, "✕ Close").click();
    },
  ];
  for (const open of [button(page, ADD), editButton(page, "Amma")]) {
    for (const go of leave) {
      await open.click();
      await expect(page).toHaveURL(/\/reminders\/add/);
      await expect(dayBox(page)).toHaveValue("20");
      await go();
      await expect(page).toHaveURL("/calendar");
      await showsDay(page, "Saturday, 20 March 2027");
    }
  }
  expect(await person.saved()).toHaveLength(1);
});

test("Reminder not found returns to the same date", async ({ page, person }) => {
  await person.has(birthday("Amma", 20, 3));
  await openMarch(page, 20);
  await expect(editButton(page, "Amma")).toBeVisible();
  await deleteDocument(`users/${person.uid}/reminders/r0`); // on another device
  await editButton(page, "Amma").click();
  await expect(page.getByText(/^Reminder not found\./)).toBeVisible();
  await button(page, "✕ Close").click();
  await showsDay(page, "Saturday, 20 March 2027");
  await showsDay(page, "No reminders on this day.");
});

test("a reminder moved to another date opens its next date", async ({ page, person }) => {
  await person.has(birthday("Amma", 20, 3), star("Paati", "Thai", "Swathi"));
  await openMarch(page, 20);
  await editButton(page, "Amma").click();
  await dayBox(page).fill("5");
  await monthBox(page).selectOption("January"); // already past this year
  await button(page, "Update Reminder").click();
  await showsDay(page, "Wednesday, 5 January 2028");
  await showsDay(page, "Amma's birthday!");
  // Back leads to the date before, and the form isn't opened again.
  await page.goBack();
  await expect(page).toHaveURL("/calendar");
  await showsDay(page, "Saturday, 20 March 2027");

  // A star birthday, which moves by its month.
  await openList(page); // opening the calendar again starts it at today
  await menuLink(page, "Calendar").click();
  await dateBox(page, 29).click();
  await editButton(page, "Paati").click();
  await field(page, "Tamil Month").selectOption("Margazhi");
  await field(page, "Star / Nakshatram").selectOption("Visakam");
  await button(page, "Update Reminder").click();
  await showsDay(page, "Friday, 24 December 2027");
  await showsDay(page, "Paati's star birthday!");

  // A new reminder, when the filled-in date is changed.
  await button(page, ADD).click();
  await expect(monthBox(page)).toHaveValue("12");
  await nameBox(page).fill("Mama");
  await monthBox(page).selectOption("June");
  await button(page, "Save Reminder").click();
  await showsDay(page, "Thursday, 24 June 2027");
  await showsDay(page, "Mama's birthday!");
});

test("a date in the past stays when the reminder is still on it", async ({ page, person }) => {
  await person.has(birthday("Amma", 5, 1));
  await page.goto("/calendar");
  await dateBox(page, 5).click();
  await editButton(page, "Amma").click();
  await field(page, "Birth Year").fill("1965");
  await button(page, "Update Reminder").click();
  await showsDay(page, "Tuesday, 5 January 2027");
  await showsDay(page, "Birthday (turning 62)");
});

test("Back after saving never opens the saved form", async ({ page, person }) => {
  await person.has(birthday("Appa", 21, 3));
  await menuLink(page, "Reminders").click();
  await expect(card(page, "Appa")).toBeVisible();
  await menuLink(page, "Calendar").click();
  for (let i = 0; i < 2; i++) await button(page, "›").click();
  await dateBox(page, 20).click();
  await button(page, ADD).click();
  await nameBox(page).fill("Amma");
  await button(page, "Save Reminder").click();
  await showsDay(page, "Amma's birthday!");
  await page.goBack();
  await expect(page).toHaveURL("/reminders/list");
});

test("leaving while it saves doesn't go back twice", async ({ page, person }) => {
  await person.has(birthday("Appa", 21, 3));
  await openList(page);
  await menuLink(page, "Calendar").click();
  for (let i = 0; i < 2; i++) await button(page, "›").click();
  await dateBox(page, 20).click();
  await button(page, ADD).click();
  await nameBox(page).fill("Amma");
  let goOn;
  await page.route(/documents:commit/, async (route) => {
    await new Promise((resolve) => (goOn = resolve));
    await route.continue();
  });
  await button(page, "Save Reminder").click();
  await expect.poll(() => Boolean(goOn)).toBe(true);
  await page.goBack();
  await expect(page).toHaveURL("/calendar"); // it loads once the save has ended
  goOn();
  await expect.poll(async () => (await person.saved()).length).toBe(2);
  await page.waitForTimeout(1_000);
  await expect(page).toHaveURL("/calendar");
  await showsDay(page, "Saturday, 20 March 2027");
});

test("+ Add opens an empty form, even from a filled-in one", async ({ page, person }) => {
  await page.setViewportSize({ width: 1280, height: 672 });
  await person.has(birthday("Amma", 20, 3));
  const expectEmpty = async () => {
    await expect(nameBox(page)).toHaveValue("");
    await expect(dayBox(page)).toHaveValue("");
    await expect(monthBox(page)).toHaveValue("1");
  };
  await openMarch(page, 20);
  await addLink(page).click();
  await expectEmpty();
  await page.goBack();

  await openMarch(page, 20);
  await button(page, ADD).click();
  await expect(dayBox(page)).toHaveValue("20");
  await addLink(page).click();
  await expectEmpty();
  // Typed in, and then "+ Add" again.
  await nameBox(page).fill("Nobody");
  await dayBox(page).fill("7");
  await addLink(page).click();
  await expectEmpty();
  // It is an ordinary form now: saving leads to the list.
  await nameBox(page).fill("Mama");
  await dayBox(page).fill("7");
  await button(page, "Save Reminder").click();
  await expect(page).toHaveURL("/reminders/list");
  await expect(card(page, "Mama")).toBeVisible();
});

test("the form opened from the list still returns to the list", async ({ page, person }) => {
  await person.has(birthday("Amma", 20, 3));
  await openList(page);
  await editButton(page, "Amma").click();
  await button(page, "✕ Close").click();
  await expect(page).toHaveURL("/reminders/list");
  await editButton(page, "Amma").click();
  await nameBox(page).fill("Amma 60");
  await button(page, "Update Reminder").click();
  await expect(page).toHaveURL("/reminders/list");
  await expect(card(page, "Amma 60")).toBeVisible();
});
