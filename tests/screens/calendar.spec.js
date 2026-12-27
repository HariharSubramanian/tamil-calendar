import {
  addLink,
  birthday,
  button,
  dateBox as day,
  expect,
  expectToFit,
  menuLink,
  star,
  test,
} from "./helpers.js";

// "Coming up" shows full dates too, so look for the chosen one only here.
const chosenDay = (page) => page.locator(".calendar-day");

test("today, the month and the next reminder are shown", async ({ page, person }) => {
  await person.has(birthday("Amma", 15, 1), birthday("Appa", 2, 2));
  await page.goto("/calendar");
  await expect(page.getByText("January 2027", { exact: true })).toBeVisible();
  await expect(page.getByText("மார்கழி – தை மாதம்", { exact: true })).toBeVisible();
  await expect(page.getByText("Amma — in 4 days")).toBeVisible();
  await expect(chosenDay(page).getByText("Monday, 11 January 2027")).toBeVisible();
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
  await expect(chosenDay(page).getByText("Friday, 29 January 2027")).toBeVisible();
  await expect(page.getByText("Birthday (turning 62)", { exact: true })).toBeVisible();
  await expect(page.getByText("Anniversary (1 year)", { exact: true })).toBeVisible();
  await expect(page.getByText("Star Birthday", { exact: true })).toBeVisible();
  await expect(page.getByText("Buy flowers")).toBeVisible();
  await day(page, 29).click();
  await expect(chosenDay(page).getByText("Friday, 29 January 2027")).toHaveCount(0);
});

test("a reminder today says so", async ({ page, person, isMobile }) => {
  await person.has(birthday("Amma", 11, 1));
  await page.goto("/calendar");
  // On a laptop the chosen day already shows it, so "Coming up" leaves it out.
  await expect(page.getByText("Amma — today!")).toHaveCount(isMobile ? 1 : 0);
  await expect(page.getByText("Amma's birthday!")).toBeVisible();
});

test("moving between months and back to today", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.goto("/calendar");
  await day(page, 31).click();
  await button(page, "›").click();
  await expect(page.getByText("February 2027", { exact: true })).toBeVisible();
  await expect(chosenDay(page).getByText("Sunday, 28 February 2027")).toBeVisible();
  await expect(day(page, 29)).toHaveCount(0);
  await button(page, "‹").click();
  await button(page, "‹").click();
  await expect(page.getByText("December 2026", { exact: true })).toBeVisible();
  await button(page, "↩ Today").click();
  await expect(chosenDay(page).getByText("Monday, 11 January 2027")).toBeVisible();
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

test("the links lead to the other pages", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await addLink(page).click();
  await expect(page).toHaveURL("/reminders/add");
  await button(page, "✕ Close").click();
  await menuLink(page, "Reminders").click();
  await expect(page).toHaveURL("/reminders/list");
  await menuLink(page, "Calendar").click();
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

// Leaves the calendar open until another moment, then comes back to it.
async function comeBackAt(page, moment) {
  await page.clock.setFixedTime(moment);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}

for (const [change, before, after, month, selected] of [
  ["day", "2027-01-11T22:00", "2027-01-12T07:00", "January 2027", "Tuesday, 12 January 2027"],
  ["month", "2027-01-31T22:00", "2027-02-01T07:00", "February 2027", "Monday, 1 February 2027"],
  ["year", "2026-12-31T22:00", "2027-01-01T07:00", "January 2027", "Friday, 1 January 2027"],
]) {
  test(`left open into a new ${change}, the new day is selected`, async ({ page, person, isMobile }) => {
    await person.has(birthday("Amma", 12, 1), birthday("Appa", 1, 2), birthday("Mama", 1, 1));
    await page.clock.setFixedTime(`${before}:00+05:30`);
    await page.goto("/calendar");
    await expect(page.getByText(/ — in 1 day$/)).toBeVisible();
    await comeBackAt(page, `${after}:00+05:30`);
    await expect(page.getByText(month, { exact: true })).toBeVisible();
    await expect(chosenDay(page).getByText(selected)).toBeVisible();
    await expect(page.getByText(/'s birthday!$/)).toBeVisible();
    await expect(page.getByText(/ — today!$/)).toHaveCount(isMobile ? 1 : 0);
    await expect(button(page, "↩ Today")).toHaveCount(0);
  });
}

test("left open overnight, a date or month the user picked stays", async ({ page, person }) => {
  await person.has(birthday("Amma", 20, 1));
  await page.goto("/calendar");
  await day(page, 15).click();
  await comeBackAt(page, "2027-01-12T07:00:00+05:30");
  await expect(page.getByText("Amma — in 8 days")).toBeVisible();
  await expect(chosenDay(page).getByText("Friday, 15 January 2027")).toBeVisible();

  // The same day number, but in another month.
  await button(page, "↩ Today").click();
  await expect(chosenDay(page).getByText("Tuesday, 12 January 2027")).toBeVisible();
  await button(page, "›").click();
  await comeBackAt(page, "2027-01-13T07:00:00+05:30");
  await expect(page.getByText("Amma — in 7 days")).toBeVisible();
  await expect(chosenDay(page).getByText("Friday, 12 February 2027")).toBeVisible();

  // No day selected at all.
  await button(page, "↩ Today").click();
  await day(page, 13).click();
  await comeBackAt(page, "2027-01-14T07:00:00+05:30");
  await expect(page.getByText("Amma — in 6 days")).toBeVisible();
  await expect(chosenDay(page).getByText(/^[A-Z][a-z]+, \d+ January 2027$/)).toHaveCount(0);
});

// Today is in the top row, so the month name has its own row to itself.
test("both Tamil months of every month fit on a small phone", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/calendar");
  const boxOf = (locator) => locator.boundingBox();
  const names = [];
  for (let i = 0; i < 12; i++) {
    const tamil = page.getByText(/ மாதம்$/);
    names.push(await tamil.textContent());
    await expectToFit(page);
    const english = await boxOf(page.getByText(/^[A-Z][a-z]+ 2027$/));
    const lines = await tamil.evaluate((e) => {
      const text = document.createRange();
      text.selectNodeContents(e);
      return new Set([...text.getClientRects()].map((r) => Math.round(r.top))).size;
    });
    expect(lines, "Tamil heading is on one line").toBe(1);
    expect(english.height, "English heading is on one line").toBeLessThan(35);
    if (i > 0) {
      const today = await boxOf(button(page, "↩ Today"));
      expect(english.y).toBeGreaterThanOrEqual(today.y + today.height);
      expect((await boxOf(tamil)).y).toBeGreaterThanOrEqual(today.y + today.height);
    }
    await button(page, "›").click();
  }
  expect(names[0]).toBe("மார்கழி – தை மாதம்");
  expect(names[5]).toBe("வைகாசி – ஆனி மாதம்");
  expect(names[11]).toBe("கார்த்திகை – மார்கழி மாதம்");
});

test("no age is shown for an old birth year of 90", async ({ page, person }) => {
  await person.has(
    birthday("Mama", 15, 1, { year: 90 }),
    birthday("Wedding", 15, 1, { year: 90, occasion: "anniversary" }),
  );
  await page.goto("/calendar");
  await day(page, 15).click();
  await expect(page.getByText("Birthday", { exact: true })).toBeVisible();
  await expect(page.getByText("Anniversary", { exact: true })).toBeVisible();
  await expect(page.getByText(/turning|years/)).toHaveCount(0);
});
