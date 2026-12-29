// "Wishes to send" on the calendar and the Reminders page. Today is Monday, 11
// January 2027.
import {
  CONNECTION,
  birthday,
  button,
  card,
  dateBox,
  expect,
  expectToFit,
  openList,
  star,
  test,
  wish,
  wishBox,
  wishRow,
} from "./helpers.js";
import { LONG, ONE_WORD, TAMIL, manyWishes } from "./everyScreen.js";

const SENT = { wishDoneFor: "2027-01-12" };
const FOUR_LAPTOPS = [
  { width: 1280, height: 672 },
  { width: 1366, height: 625 },
  { width: 1440, height: 780 },
  { width: 1536, height: 730 },
];
const rows = (page) => wishBox(page).getByRole("listitem");
const sendLink = (page, label) =>
  wishRow(page, label).getByRole("link", { name: `Send wish: ${label}` });
const notSent = (page, label) => button(page, `Not sent yet: ${label}`);

test("the right wishes, words and order, on both pages", async ({ page, person }) => {
  await person.has(
    birthday("Three", 8, 1, wish()),
    birthday("Four", 7, 1, wish()),
    birthday("Two", 9, 1, { occasion: "anniversary", ...wish() }),
    birthday("Yesterday", 10, 1, wish()),
    birthday("Tomorrow", 12, 1, wish()),
    birthday("Today", 11, 1, wish("Hi", { by: "sms", phone: "+447700900123" })),
    birthday("Later", 13, 1, wish()),
    birthday("Off", 11, 1),
  );
  for (const open of [() => page.goto("/calendar"), () => openList(page)]) {
    await open();
    await expect(rows(page)).toHaveText([
      "TodayBirthday is todaySend wish",
      "TomorrowBirthday is tomorrowSend wish",
      "YesterdayBirthday was yesterdaySend wish",
      "TwoAnniversary was 2 days agoSend wish",
      "ThreeBirthday was 3 days agoSend wish",
    ]);
    await expect(sendLink(page, "Two")).toHaveAttribute(
      "href",
      "/reminders/wish/r2?for=2027-01-09",
    );
  }
});

test("a star birthday, with both dates", async ({ page, person }) => {
  // Margazhi and Visakam: 6 December 2026 is not one of them, 3 January 2027 is.
  await page.clock.setFixedTime("2027-01-05T10:00:00+05:30");
  await person.has(star("Paati", "Margazhi", "Visakam", { starRepeat: "both", ...wish() }));
  await page.goto("/calendar");
  await expect(wishRow(page, "Paati")).toContainText("Star birthday was 2 days ago");
});

test("no box when nothing waits", async ({ page, person }) => {
  await person.has(birthday("Amma", 15, 1, wish()), birthday("Appa", 11, 1));
  await page.goto("/calendar");
  await expect(dateBox(page, 15)).toBeVisible();
  await expect(wishBox(page)).toHaveCount(0);
  await openList(page);
  await expect(card(page, "Amma")).toBeVisible();
  await expect(wishBox(page)).toHaveCount(0);
});

test("the box is at the top, and changes “Coming up”", async ({ page, person, isMobile }) => {
  await person.has(
    birthday("Amma", 12, 1, wish()),
    birthday("Late", 9, 1, wish()),
    birthday("Appa", 20, 1),
  );
  await page.goto("/calendar");
  await expect(rows(page)).toHaveCount(2);
  const box = await wishBox(page).boundingBox();
  const month = await page.locator(".calendar-month").boundingBox();
  const day = await page.locator(".calendar-day").boundingBox();
  const coming = page.locator(".coming-up li");
  if (isMobile) {
    expect(box.y + box.height).toBeLessThanOrEqual(month.y);
    await expect(coming).toHaveCount(0);
  } else {
    expect(box.x).toBeGreaterThan(month.x + month.width);
    expect(box.y).toBe(month.y);
    expect(box.y + box.height).toBeLessThanOrEqual(day.y);
    await expect(coming).toHaveCount(1);
    await expect(coming).toContainText("Appa");
  }
  await openList(page);
  const first = await page.getByRole("heading", { level: 3 }).first().boundingBox();
  const list = await wishBox(page).boundingBox();
  expect(list.y + list.height).toBeLessThanOrEqual(first.y);
});

test("a sent wish is only on the Reminders page, and can be taken back", async ({ page, person, isMobile }) => {
  await person.has(birthday("Amma", 12, 1, { ...wish(), ...SENT }));
  await page.goto("/calendar");
  // Nothing waits, so "Coming up" is back.
  await expect(page.locator(".coming-up li")).toContainText("Amma — tomorrow");
  await expect(wishBox(page)).toHaveCount(0);

  await openList(page);
  await expect(wishRow(page, "Amma")).toHaveText(/Birthday is tomorrow\s*Sent\s*Not sent yet/);
  await expect(wishRow(page, "Amma").locator("svg")).toBeVisible();
  await expect(sendLink(page, "Amma")).toHaveCount(0);

  await page.context().setOffline(true);
  await notSent(page, "Amma").click();
  await expect(wishRow(page, "Amma")).toContainText(`Could not save. ${CONNECTION}`);
  await expect(wishRow(page, "Amma")).toContainText("Not sent yet");
  await page.context().setOffline(false);
  expect((await person.saved())[0]).toMatchObject(SENT);

  await notSent(page, "Amma").click();
  await expect(sendLink(page, "Amma")).toBeFocused();
  await expect(wishRow(page, "Amma")).not.toContainText("Could not save");
  expect((await person.saved())[0]).toMatchObject({ ...wish(), wishDoneFor: null });
  await page.goto("/calendar");
  await expect(sendLink(page, "Amma")).toBeVisible();
  if (isMobile) await expect(page.locator(".coming-up li")).toHaveCount(0);
});

test("a sent wish is gone after 3 days", async ({ page, person }) => {
  await person.has(birthday("Amma", 12, 1, { ...wish(), ...SENT }));
  for (const [day, count] of [[15, 1], [16, 0]]) {
    await page.clock.setFixedTime(`2027-01-${day}T10:00:00+05:30`);
    await openList(page);
    await expect(card(page, "Amma").first()).toBeVisible();
    await expect(rows(page)).toHaveCount(count);
  }
});

test("a page left open at midnight moves to the new day", async ({ page, person }) => {
  await page.clock.setFixedTime("2026-12-31T23:59:30+05:30");
  await person.has(
    birthday("Eve", 31, 12, wish()),
    birthday("New year", 1, 1, wish()),
    birthday("Second", 2, 1, wish()),
    birthday("Old", 28, 12, wish()),
  );
  const midnight = async (time) => {
    await page.clock.setFixedTime(time);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  };
  for (const path of ["/calendar", "/reminders/list"]) {
    await midnight("2026-12-31T23:59:30+05:30");
    await page.goto(path);
    await expect(rows(page)).toHaveText([/^EveBirthday is today/, /^New yearBirthday is tomorrow/, /^OldBirthday was 3 days ago/]);
    await midnight("2027-01-01T00:00:10+05:30");
    await expect(rows(page)).toHaveText([/^New yearBirthday is today/, /^SecondBirthday is tomorrow/, /^EveBirthday was yesterday/]);
  }
});

test("long names never push a button out, from 260px", async ({ page, person }) => {
  await person.has(
    ...manyWishes,
    birthday(`${LONG} 2`, 12, 1, { ...wish(), ...SENT }),
  );
  for (const width of [260, 280, 320, 360, 390, 768, 900, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [open, count] of [[() => page.goto("/calendar"), 3], [() => openList(page), 5]]) {
      await open();
      await expect(rows(page)).toHaveCount(count);
      await expectToFit(page);
      const box = await wishBox(page).boundingBox();
      for (const one of await wishBox(page).locator("a, button").all()) {
        const { x, width: wide, height } = await one.boundingBox();
        expect(x).toBeGreaterThanOrEqual(box.x);
        expect(x + wide).toBeLessThanOrEqual(box.x + box.width);
        expect(height).toBeGreaterThanOrEqual(44);
      }
    }
  }
  for (const name of [LONG, TAMIL, ONE_WORD]) await expect(sendLink(page, name)).toBeVisible();
});

for (const { width, height } of FOUR_LAPTOPS) {
  test(`at ${width}x${height}, the month still fits beside the wishes`, async ({ page, person }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/calendar");
    await expect(dateBox(page, 31)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const place = () => page.locator(".month-grid").evaluate((e) => JSON.stringify(e.getBoundingClientRect()));
    const before = await place();
    await person.has(birthday("Amma", 12, 1, wish()), birthday("Appa", 9, 1, wish()), birthday("Akka", 5, 3));
    await page.reload();
    await expect(rows(page)).toHaveCount(2);
    expect(await place()).toBe(before);
    expect(JSON.parse(before).bottom).toBeLessThanOrEqual(height);
  });
}
