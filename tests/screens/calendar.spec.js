import {
  birthday,
  button,
  expect,
  expectToFit,
  knownBug,
  star,
  test,
} from "./helpers.js";

const day = (page, number) => page.getByText(String(number), { exact: true });

test("today, the month and the next reminder are shown", async ({ page, person }) => {
  await person.has(birthday("Amma", 15, 1), birthday("Appa", 2, 2));
  await page.goto("/calendar");
  await expect(page.getByText("January 2027", { exact: true })).toBeVisible();
  await expect(page.getByText("தை மாதம்")).toBeVisible();
  await expect(page.getByText("Amma — in 4 days")).toBeVisible();
  await expect(page.getByText("January 11, 2027")).toBeVisible();
  await expect(page.getByText("No reminders on this day.")).toBeVisible();
  await expect(day(page, 31)).toBeVisible();
  await expectToFit(page);
});

test("tapping a day shows its reminders of every type", async ({ page, person }) => {
  // Swathi in Thai 2027 is on 29 January.
  await person.has(
    birthday("Amma", 29, 1, { year: 1965 }),
    birthday("Wedding", 29, 1, {
      occasion: "anniversary",
      year: 2026,
      alertMessage: "Buy flowers",
    }),
    star("Paati", "Thai", "Swathi"),
  );
  await page.goto("/calendar");
  await day(page, 29).click();
  await expect(page.getByText("January 29, 2027")).toBeVisible();
  await expect(page.getByText("Birthday (turning 62)", { exact: true })).toBeVisible();
  await expect(page.getByText("Anniversary (1 year)", { exact: true })).toBeVisible();
  await expect(page.getByText("Star Birthday", { exact: true })).toBeVisible();
  await expect(page.getByText("Buy flowers")).toBeVisible();
  await day(page, 29).click();
  await expect(page.getByText("January 29, 2027")).toHaveCount(0);
});

test("a reminder today says so", async ({ page, person }) => {
  await person.has(birthday("Amma", 11, 1));
  await page.goto("/calendar");
  await expect(page.getByText("Amma — today!")).toBeVisible();
  await expect(page.getByText("Amma's birthday!")).toBeVisible();
});

test("moving between months and back to today", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.goto("/calendar");
  await day(page, 31).click();
  await button(page, "›").click();
  await expect(page.getByText("February 2027", { exact: true })).toBeVisible();
  await expect(page.getByText("February 28, 2027")).toBeVisible();
  await expect(day(page, 29)).toHaveCount(0);
  await button(page, "‹").click();
  await button(page, "‹").click();
  await expect(page.getByText("December 2026", { exact: true })).toBeVisible();
  await button(page, "↩ Today").click();
  await expect(page.getByText("January 11, 2027")).toBeVisible();
  await expect(button(page, "↩ Today")).toHaveCount(0);
});

test("29 February is shown only in a leap year", async ({ page, person }) => {
  await person.has(birthday("Leap", 29, 2));
  await page.goto("/calendar");
  await expect(page.getByText("Leap — in 414 days")).toBeVisible();
  for (let i = 0; i < 13; i++) await button(page, "›").click();
  await expect(page.getByText("February 2028", { exact: true })).toBeVisible();
  await day(page, 29).click();
  await expect(page.getByText("Leap's birthday!")).toBeVisible();
});

test("the buttons lead to the other pages", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await button(page, "+ Add").click();
  await expect(page).toHaveURL("/reminders/add");
  await button(page, "✕ Close").click();
  await button(page, "View all").click();
  await expect(page).toHaveURL("/reminders/list");
  await button(page, "✕ Close").click();
  await expect(page).toHaveURL("/calendar");
});

test("left open overnight, the countdown moves on", async ({ page, person }) => {
  await person.has(birthday("Amma", 15, 1));
  await page.goto("/calendar");
  await expect(page.getByText("Amma — in 4 days")).toBeVisible();
  await page.clock.setFixedTime("2027-01-12T07:00:00+05:30");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("Amma — in 3 days")).toBeVisible();
});

// Reported in v1.5.1 and not fixed there.
test("KNOWN BUG: left open overnight, yesterday is still selected", async ({ page, person }) => {
  await person.has(birthday("Amma", 12, 1));
  await page.goto("/calendar");
  await expect(page.getByText("January 11, 2027")).toBeVisible();
  await page.clock.setFixedTime("2027-01-12T07:00:00+05:30");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("Amma — today!")).toBeVisible();
  await knownBug(() =>
    expect(page.getByText("January 12, 2027")).toBeVisible({ timeout: 2_000 }),
  );
  await expect(page.getByText("January 11, 2027")).toBeVisible();
});

test("KNOWN BUG: late December isn't called Margazhi", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.clock.setFixedTime("2027-12-25T10:00:00+05:30");
  await page.goto("/calendar");
  await expect(page.getByText("December 2027", { exact: true })).toBeVisible();
  await knownBug(() =>
    expect(page.getByText("மார்கழி மாதம்")).toBeVisible({ timeout: 2_000 }),
  );
  await expect(page.getByText("கார்த்திகை மாதம்")).toBeVisible();
});
