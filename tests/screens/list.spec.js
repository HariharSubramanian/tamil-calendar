import {
  birthday,
  button,
  card,
  confirmDelete,
  deleteButton,
  expect,
  expectToFit,
  openList,
  star,
  test,
} from "./helpers.js";

test("a new user is told how to start", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await openList(page);
  await expect(page.getByText("No reminders yet. Tap “+ Add” to create one.")).toBeVisible();
});

test("reminders are in date order, with the right words for each type", async ({ page, person }) => {
  await person.has(
    birthday("New year", 5, 1),
    birthday("Wedding", 20, 6, { occasion: "anniversary", year: 2010 }),
    star("Paati", "Margazhi", "Visakam"),
    birthday("Amma", 12, 1, { year: 1965 }),
    birthday("Today", 11, 1),
    star("Thatha", "Thai", "Swathi"),
  );
  await openList(page);
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "Upcoming this year",
    "Next year or later",
  ]);
  const names = await page
    .getByRole("listitem")
    .getByRole("link")
    .locator("xpath=./span[1]/span[1]")
    .allTextContents();
  expect(names).toEqual(["Today", "Amma", "Thatha", "Wedding", "Paati", "New year"]);

  await expect(card(page, "Today")).toContainText("Today");
  await expect(card(page, "Amma")).toContainText("Tomorrow");
  await expect(card(page, "Amma")).toContainText("12 January · turning 62");
  await expect(card(page, "Amma").getByText(/^Birthday/)).toBeVisible();
  await expect(page.getByText("Date of Birth")).toHaveCount(0);
  await expect(card(page, "Thatha")).toContainText("in 18 days");
  await expect(card(page, "Thatha")).toContainText("தை · சுவாதி");
  await expect(card(page, "Thatha")).toContainText("29 January");
  await expect(card(page, "Wedding")).toContainText("20 June · 17th anniversary");
  await expect(card(page, "Paati")).toContainText("24 December");
  await expect(card(page, "New year")).toContainText("5 January 2028");
  await expectToFit(page);
});

test("only reminders with email off say so", async ({ page, person }) => {
  await person.has(
    birthday("Old", 15, 1),
    birthday("On", 16, 1, { emailMe: true }),
    birthday("Off", 17, 1, { emailMe: false }),
  );
  await openList(page);
  await expect(card(page, "Off")).toContainText("Email off");
  await expect(page.getByText("Email off")).toHaveCount(1);
});

test("tapping a reminder opens its date on the calendar", async ({ page, person }) => {
  await person.has(birthday("Appa", 2, 6));
  await openList(page);
  await page.getByText("Appa", { exact: true }).click();
  await expect(page.getByText("June 2027", { exact: true })).toBeVisible();
  await expect(page.getByText("Wednesday, 2 June 2027")).toBeVisible();
  await expect(page.getByText("Appa's birthday!")).toBeVisible();
});

test("an old reminder with a date that doesn't exist is marked", async ({ page, person }) => {
  await person.has(birthday("Broken", 31, 4), birthday("Amma", 15, 1));
  await openList(page);
  await expect(card(page, "Broken")).toContainText("This date doesn’t exist.");
  await expect(card(page, "Amma")).toContainText("15 January");
});

test("opening the list corrects wrong email dates", async ({ page, person }) => {
  await person.has(birthday("Amma", 15, 1, { occurrences: ["2099-01-01"] }));
  await openList(page);
  await expect
    .poll(async () => (await person.saved())[0].occurrences)
    .toEqual(["2027-01-15", "2028-01-15", "2029-01-15", "2030-01-15", "2031-01-15"]);
});

test("deleting asks first, and removes only that reminder", async ({ page, person }) => {
  await person.has(birthday("Amma", 15, 1), birthday("Appa", 16, 1));
  await openList(page);
  await deleteButton(page, "Amma").click();
  await expect(page.getByText("Delete “Amma”? This can’t be undone.")).toBeVisible();
  await button(page, "Cancel").click();
  await expect(page.getByText(/can’t be undone/)).toHaveCount(0);
  expect(await person.saved()).toHaveLength(2);

  await deleteButton(page, "Amma").click();
  await confirmDelete(page).click();
  await expect(card(page, "Amma")).toHaveCount(0);
  await expect(card(page, "Appa")).toBeVisible();
  expect((await person.saved()).map((r) => r.label)).toEqual(["Appa"]);
});

// Versions before v1.4.2 accepted "90" for 1990.
test("an old year of 90 gives no age, and the saved reminder keeps it", async ({ page, person }) => {
  const old = [
    birthday("Mama", 15, 1, { year: 90 }),
    birthday("Wedding", 16, 1, { year: 90, occasion: "anniversary" }),
  ];
  await person.has(...old, birthday("Amma", 17, 1, { year: 1965 }));
  await openList(page);
  await expect(card(page, "Amma")).toContainText("17 January · turning 62");
  await expect(card(page, "Mama")).toContainText("15 January");
  await expect(card(page, "Mama")).not.toContainText("turning");
  await expect(card(page, "Wedding")).toContainText("16 January");
  await expect(card(page, "Wedding")).not.toContainText(/\d(st|nd|rd|th) anniversary/);
  // The app has finished correcting the email dates by now, and nothing else.
  await expect
    .poll(async () => (await person.saved()).every((r) => r.occurrences))
    .toBe(true);
  const saved = await person.saved();
  for (const reminder of old) {
    expect(saved.find((r) => r.label === reminder.label)).toMatchObject(reminder);
  }
});
