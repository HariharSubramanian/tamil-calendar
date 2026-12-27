// The month: its height, what each date box shows, Tamil dates, and "Coming up".
import {
  birthday,
  button,
  dateBox,
  expect,
  menuLink,
  star,
  test,
} from "./helpers.js";
import { expectGoodPage } from "./goodPage.js";

const PHONES = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
];
// A whole month must fit in these without scrolling.
const FOUR_LAPTOPS = [
  { width: 1280, height: 672 },
  { width: 1366, height: 625 },
  { width: 1440, height: 780 },
  { width: 1536, height: 730 },
];
const LAPTOPS = [
  { width: 900, height: 700 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  ...FOUR_LAPTOPS,
];
const sizeName = ({ width, height }) => `${width}x${height}`;

const ENGLISH = "Venkatasubramaniaswamy Balasubrahmanyan Thiruvenkatanathan";
const TAMIL = "கோயம்புத்தூர் பெரியம்மாவின் மூத்த மகள் காமாட்சி";
// One, two and four long names on a date, in both languages. 15 January is also
// Thai 1, 11 January is today, and 1 January is the first of the English month.
const LONG_NAMES = [
  birthday(ENGLISH, 1, 1),
  birthday(TAMIL, 15, 1),
  ...[ENGLISH, TAMIL].map((name) => birthday(name, 11, 1)),
  ...[TAMIL, TAMIL].map((name) => birthday(name, 20, 1)),
  ...[ENGLISH, TAMIL, ENGLISH, TAMIL].map((name) => birthday(name, 21, 1)),
  ...[TAMIL, TAMIL, TAMIL, ENGLISH].map((name) => birthday(name, 31, 1)),
];

const next = (page) => button(page, "›").click();
const monthTitle = (page) => page.locator(".month-title");

async function openCalendar(page, size) {
  if (size) await page.setViewportSize(size);
  await page.goto("/calendar");
  await expect(monthTitle(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // The measurements below mean nothing with another font.
  const loaded = await page.evaluate(() =>
    [...document.fonts]
      .filter((f) => f.status === "loaded" && f.family.includes("Noto Sans Tamil"))
      .map((f) => /^U\+0?964/i.test(f.unicodeRange)),
  );
  expect(new Set(loaded), "Tamil and English letters").toEqual(new Set([true, false]));
}

// Measures the ink of every word in every date box: what is cut off, and what
// touches something else. Runs in the browser.
function findBoxProblems() {
  const problems = [];
  const pen = document.createElement("canvas").getContext("2d");
  const inkOf = (e) => {
    const style = getComputedStyle(e);
    const words = document.createRange();
    words.selectNodeContents(e);
    const area = words.getBoundingClientRect();
    pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const ink = pen.measureText(e.textContent);
    const letters = ink.fontBoundingBoxAscent + ink.fontBoundingBoxDescent;
    const line = area.top + (area.height - letters) / 2 + ink.fontBoundingBoxAscent;
    const own = e.getBoundingClientRect();
    const isName = e.classList.contains("day-name"); // ends in "…" if long
    return {
      left: area.left,
      right: isName ? Math.min(area.right, own.right) : area.right,
      top: line - ink.actualBoundingBoxAscent,
      bottom: line + ink.actualBoundingBoxDescent,
    };
  };
  for (const box of document.querySelectorAll(".day")) {
    const edge = box.getBoundingClientRect();
    const border = parseFloat(getComputedStyle(box).borderTopWidth);
    const parts = [
      ...box.querySelectorAll(
        ".day-number, .day-more, .day-name, .day-month, .day-tamil, .day-dots",
      ),
    ]
      .filter((e) => e.checkVisibility())
      .map((e) => ({
        what: `${box.getAttribute("aria-label")}: ${e.className} "${e.textContent.slice(0, 20)}"`,
        clip: e.classList.contains("day-name") ? e.getBoundingClientRect() : null,
        ...(e.classList.contains("day-dots")
          ? e.getBoundingClientRect().toJSON()
          : inkOf(e)),
      }));
    for (const part of parts) {
      if (
        part.left < edge.left + border ||
        part.right > edge.right - border ||
        part.top < edge.top + border ||
        part.bottom > edge.bottom - border ||
        (part.clip &&
          (part.top < part.clip.top - 0.5 || part.bottom > part.clip.bottom + 0.5))
      ) {
        problems.push(`cut off: ${part.what}`);
      }
    }
    parts.forEach((a, i) => {
      for (const b of parts.slice(i + 1)) {
        if (
          a.left < b.right &&
          b.left < a.right &&
          a.top < b.bottom &&
          b.top < a.bottom
        ) {
          problems.push(`overlap: ${a.what} and ${b.what}`);
        }
      }
    });
  }
  return problems;
}
const expectGoodBoxes = async (page, where) =>
  expect(await page.evaluate(findBoxProblems), where).toEqual([]);

const boxSizes = (page) =>
  page.locator(".day").evaluateAll((all) => [
    ...new Set(
      all.map((e) => Math.round(e.getBoundingClientRect().height * 10) / 10),
    ),
  ]);

// ---------------------------------------------------------------------------
// The whole month fits
// ---------------------------------------------------------------------------
for (const size of FOUR_LAPTOPS) {
  test(`at ${sizeName(size)}, every month fits without scrolling`, async ({ page, person }) => {
    await person.has(...LONG_NAMES, birthday("Amma", 12, 6), birthday("Appa", 2, 9));
    await openCalendar(page, size);
    await button(page, "‹").click(); // December 2026
    const heights = new Set();
    for (let i = 0; i < 14; i++) {
      const month = await monthTitle(page).textContent();
      const { bottom, shown, rows } = await page.evaluate(() => ({
        bottom: document.querySelector(".month-grid").getBoundingClientRect().bottom,
        shown: window.innerHeight,
        rows: new Set(
          [...document.querySelectorAll(".day")].map((e) => e.getBoundingClientRect().top),
        ).size,
      }));
      if (month === "January 2027") expect(rows).toBe(6);
      expect(bottom, month).toBeLessThanOrEqual(shown);
      for (const height of await boxSizes(page)) heights.add(height);
      await next(page);
    }
    // One height for every row of every month, whatever is in it.
    expect(heights.size).toBe(1);
    const [height] = heights;
    expect(height).toBeGreaterThanOrEqual(62);
    expect(height).toBeLessThanOrEqual(104);
  });
}

for (const size of FOUR_LAPTOPS) {
  test(`at ${sizeName(size)}, a page with ordinary names doesn't scroll at all`, async ({ page, person }) => {
    await person.has(birthday("Amma", 20, 1), birthday("Appa", 2, 2), birthday("Akka", 5, 3));
    await openCalendar(page, size); // six weeks, an empty day chosen, three coming up
    await expect(page.locator(".coming-up li")).toHaveCount(3);
    const extra = () =>
      page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    expect(await extra()).toBe(0);
    await dateBox(page, 20).click();
    expect(await extra()).toBe(0);
  });
}

test("rows are never lower than 60px or higher than 104px", async ({ page, person }) => {
  await person.has(...LONG_NAMES);
  await openCalendar(page, { width: 1280, height: 420 });
  expect(await boxSizes(page)).toEqual([60]);
  await expectGoodBoxes(page);
  const scrolls = await page.evaluate(
    () => document.documentElement.scrollHeight > window.innerHeight,
  );
  expect(scrolls).toBe(true);
  await page.setViewportSize({ width: 1280, height: 1300 });
  expect(await boxSizes(page)).toEqual([104]);
});

for (const size of [...PHONES, ...LAPTOPS]) {
  test(`at ${sizeName(size)}, Today never moves, or moves the month name`, async ({ page, person }) => {
    expect(person.uid).toBeTruthy();
    await openCalendar(page, size);
    // The middle, because the names have different lengths.
    const nameAt = async () => {
      const box = await monthTitle(page).boundingBox();
      return [Math.round(box.x + box.width / 2), Math.round(box.y)];
    };
    const today = button(page, "↩ Today");
    await expect(today).toHaveCount(0);
    const name = await nameAt();
    await dateBox(page, 12).click();
    const place = await today.boundingBox();
    expect(await nameAt()).toEqual(name);
    for (let i = 0; i < 12; i++) {
      await next(page);
      expect(await today.boundingBox()).toEqual(place);
      expect(await nameAt()).toEqual(name);
    }
    await today.click();
    await expect(today).toHaveCount(0);
    expect(await nameAt()).toEqual(name);
  });
}

// ---------------------------------------------------------------------------
// What each box shows
// ---------------------------------------------------------------------------
// The last two are the smallest box with words, 85x62, and with two names, 85x75.
const WITH_WORDS = [
  ...LAPTOPS.slice(1),
  { width: 987, height: 592 },
  { width: 987, height: 670 },
];

for (const size of WITH_WORDS) {
  test(`at ${sizeName(size)}, nothing in a date box is cut off or overlaps`, async ({ page, person }) => {
    await person.has(...LONG_NAMES);
    await openCalendar(page, size);
    await expect(page.locator(".day-dots:visible")).toHaveCount(0);
    await expectGoodBoxes(page, "January 2027");
    for (const number of [1, 15, 21, 31]) {
      await dateBox(page, number).click();
      await expectGoodBoxes(page, `with ${number} January chosen`);
    }
    await expectGoodPage(page);

    // On the way, each of the 12 Tamil months starts once.
    const seen = new Set();
    for (let i = 0; i < 12; i++) {
      await next(page);
      const names = page.locator(".day-month:visible");
      await expect(names).toHaveCount(i === 11 ? 0 : 2); // January has reminders on both
      for (const name of await names.allTextContents()) seen.add(name);
      await expectGoodBoxes(page, await monthTitle(page).textContent());
    }
    expect(seen.size).toBe(12);
  });
}

test("the smallest boxes with words are really 85x62 and 85x75", async ({ page, person }) => {
  await person.has(...LONG_NAMES);
  const measure = () =>
    page.locator(".day").first().evaluate((e) => {
      const { width, height } = e.getBoundingClientRect();
      return [width, height].map(Math.round);
    });
  const names = dateBox(page, 21).locator(".day-name:visible");
  await openCalendar(page, { width: 987, height: 592 });
  expect(await measure()).toEqual([85, 62]);
  await expect(names).toHaveCount(1);
  await expect(dateBox(page, 21).getByText("+3", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 987, height: 670 });
  expect(await measure()).toEqual([85, 75]);
  await expect(names).toHaveCount(2);
  await expect(dateBox(page, 21).getByText("+2", { exact: true })).toBeVisible();
  // A little narrower, or a little lower, and there are dots instead.
  for (const small of [{ width: 979, height: 670 }, { width: 987, height: 585 }]) {
    await page.setViewportSize(small);
    await expect(names).toHaveCount(0);
    await expect(dateBox(page, 21).locator(".day-dots")).toBeVisible();
  }
});

for (const size of FOUR_LAPTOPS) {
  test(`at ${sizeName(size)}, a box shows its dates, names and count in their places`, async ({ page, person }) => {
    await person.has(...LONG_NAMES, birthday("Amma", 5, 1));
    await openCalendar(page, size);
    const two = (await boxSizes(page))[0] >= 75;
    const visible = (box, part) => box.locator(`${part}:visible`);
    const spot = async (locator, box) => {
      const inner = await locator.boundingBox();
      const outer = await box.boundingBox();
      return {
        left: inner.x - outer.x,
        right: outer.x + outer.width - inner.x - inner.width,
        top: inner.y - outer.y,
        bottom: outer.y + outer.height - inner.y - inner.height,
      };
    };

    const empty = dateBox(page, 14);
    await expect(empty.locator(":scope > :visible")).toHaveText(["14", "30"]);
    const number = await spot(empty.locator(".day-number"), empty);
    const tamil = await spot(empty.locator(".day-tamil"), empty);
    expect(Math.max(number.left, number.top)).toBeLessThan(8);
    expect(Math.max(tamil.right, tamil.bottom)).toBeLessThan(8);
    await expect(empty.locator(".day-number")).toHaveCSS("font-size", "20px");
    await expect(empty.locator(".day-number")).toHaveCSS("font-weight", "700");
    await expect(empty.locator(".day-tamil")).toHaveCSS("font-size", "12px");

    // Names take the place of the month name.
    await expect(visible(dateBox(page, 1), ".day-month")).toHaveCount(0);
    await expect(visible(dateBox(page, 15), ".day-month")).toHaveCount(0);
    await expect(visible(dateBox(page, 15), ".day-tamil")).toHaveText("1");
    for (const [day, count] of [[5, 1], [20, 2], [21, 4]]) {
      const box = dateBox(page, day);
      const shown = Math.min(count, two ? 2 : 1);
      await expect(visible(box, ".day-name")).toHaveCount(shown);
      await expect(visible(box, ".day-more")).toHaveText(
        count > shown ? [`+${count - shown}`] : [],
      );
    }
    const more = await spot(visible(dateBox(page, 21), ".day-more"), dateBox(page, 21));
    expect(Math.max(more.right, more.top)).toBeLessThan(8);
    const name = await spot(dateBox(page, 5).locator(".day-name"), dateBox(page, 5));
    expect(Math.abs(name.left - name.right)).toBeLessThan(2);

    // With no reminders: on the 1st, and on Tamil day 1.
    await next(page);
    await expect(visible(dateBox(page, 1), ".day-month")).toHaveText("தை");
    await expect(visible(dateBox(page, 13), ".day-month")).toHaveText("மாசி");
    await expect(visible(dateBox(page, 13), ".day-tamil")).toHaveText("1");
    const month = await spot(dateBox(page, 13).locator(".day-month"), dateBox(page, 13));
    expect(Math.abs(month.left - month.right)).toBeLessThan(2);
  });
}

test("at 900px the boxes are small, and show a dot and no words", async ({ page, person }) => {
  await person.has(...LONG_NAMES);
  await openCalendar(page, LAPTOPS[0]);
  await expect(page.locator(".day-name:visible, .day-month:visible, .day-more:visible")).toHaveCount(0);
  await expect(dateBox(page, 21).locator(".day-dots > :visible")).toHaveCount(1);
  await expect(page.locator(".day-tamil:visible")).toHaveCount(31);
  for (let i = 0; i < 12; i++) {
    await expectGoodBoxes(page, await monthTitle(page).textContent());
    await next(page);
  }
});

for (const size of PHONES) {
  test(`at ${size.width}px, the boxes show only the date and dots, as before`, async ({ page, person }) => {
    await person.has(...LONG_NAMES);
    await openCalendar(page, size);
    await expect(page.locator(".day-name:visible, .day-month:visible, .day-more:visible, .day-tamil:visible")).toHaveCount(0);
    await expect(dateBox(page, 21).locator(".day-dots > :visible")).toHaveCount(3);
    await expect(dateBox(page, 20).locator(".day-dots > :visible")).toHaveCount(2);
    await expect(dateBox(page, 14).locator(".day-number")).toHaveCSS("font-size", "16px");
    await expect(dateBox(page, 14).locator(".day-number")).toHaveCSS("font-weight", "400");
    expect(await boxSizes(page)).toEqual([50]);
    await expectGoodBoxes(page);
  });
}

// ---------------------------------------------------------------------------
// The chosen day, and "Coming up"
// ---------------------------------------------------------------------------
for (const size of [...PHONES, ...LAPTOPS]) {
  test(`at ${sizeName(size)}, the chosen day shows its Tamil date and star`, async ({ page, person }) => {
    await person.has(birthday("Amma", 27, 12));
    await openCalendar(page, size);
    await button(page, "‹").click();
    await dateBox(page, 27).click();
    const panel = page.locator(".calendar-day");
    await expect(panel.getByText("Sunday, 27 December 2026")).toBeVisible();
    await expect(panel.getByText("மார்கழி 12 · ஆயில்யம்", { exact: true })).toBeVisible();
    await expect(dateBox(page, 27)).toHaveAccessibleName("Sunday, 27 December 2026, 1 reminder");
    await expect(dateBox(page, 26)).toHaveAccessibleName("Saturday, 26 December 2026");
    await expect(page.getByText("Reminder", { exact: true })).toHaveCount(0);
    await expect(page.getByText(person.email)).toHaveCount(0);
    await expectGoodPage(page);
    for (const [number, tamil] of [[1, "கார்த்திகை 15"], [16, "மார்கழி 1"]]) {
      await dateBox(page, number).click();
      await expect(panel.getByText(new RegExp(`^${tamil} · `))).toBeVisible();
    }
    await menuLink(page, "Settings").click();
    await expect(page.getByText(`sent to ${person.email}`)).toBeVisible();
  });
}

test.describe("on a device in the USA", () => {
  test.use({ timezoneId: "America/Los_Angeles" });
  test("the Tamil dates are the same", async ({ page, person }) => {
    expect(person.uid).toBeTruthy();
    await openCalendar(page, { width: 1280, height: 672 });
    await expect(dateBox(page, 14).locator(".day-tamil")).toHaveText("30");
    await expect(dateBox(page, 15).locator(".day-tamil")).toHaveText("1");
    await button(page, "‹").click();
    await dateBox(page, 27).click();
    await expect(page.getByText("மார்கழி 12 · ஆயில்யம்", { exact: true })).toBeVisible();
  });
});

for (const size of LAPTOPS) {
  test(`at ${sizeName(size)}, Coming up leaves out the chosen day and opens dates`, async ({ page, person }) => {
    await person.has(
      birthday("Amma", 11, 1), // today
      birthday("Appa", 12, 1),
      birthday("Akka", 12, 1),
      birthday("Mama", 2, 6),
      birthday("Leap", 29, 2), // next in 2028
    );
    await openCalendar(page, size);
    const items = page.locator(".coming-up").getByRole("button");
    const panel = page.locator(".calendar-day");
    const label = (name) => new RegExp(`^${name} — `);
    // Today is chosen, so Amma is left out, and three others are still shown.
    await expect(items).toHaveText([label("Akka"), label("Appa"), label("Mama")]);
    await expect(items.nth(2)).toContainText("Wednesday, 2 June 2027");
    // With another day chosen, she is back.
    await dateBox(page, 13).click();
    await expect(items).toHaveText([label("Amma"), label("Akka"), label("Appa")]);
    // Both on the 12th are left out together.
    await dateBox(page, 12).click();
    await expect(items).toHaveText([label("Amma"), label("Mama"), label("Leap")]);

    // Another year, from the keyboard.
    await items.nth(2).focus();
    await page.keyboard.press("Enter");
    await expect(monthTitle(page)).toHaveText("February 2028");
    await expect(panel.getByText("Tuesday, 29 February 2028")).toBeVisible();
    await expect(panel).toBeFocused();
    // The next date, not the reminder itself, decides: 2 June 2028 is not her next.
    await dateBox(page, 2).click();
    await expect(items).toHaveText([label("Amma"), label("Akka"), label("Appa")]);
    await items.first().click();
    await expect(panel.getByText("Monday, 11 January 2027")).toBeVisible();
    await expect(panel).toBeFocused();
    // Another month.
    await items.nth(2).click();
    await expect(monthTitle(page)).toHaveText("June 2027");
    await expect(panel.getByText("Mama's birthday!")).toBeVisible();
    // The same reminder on its date a year later is not the same date.
    for (let i = 0; i < 12; i++) await next(page);
    await expect(panel.getByText("Friday, 2 June 2028")).toBeVisible();
    await expect(panel.getByText("Mama's birthday!")).toBeVisible();
    await expect(items).toHaveText([label("Amma"), label("Akka"), label("Appa")]);
  });
}

test("Coming up says when nothing else is left, and is hidden with no reminders", async ({ page, person }) => {
  const heading = page.getByRole("heading", { name: "Coming up" });
  await openCalendar(page, { width: 1280, height: 672 });
  await expect(heading).toHaveCount(0);
  await expect(page.getByText("No other reminders coming up.")).toHaveCount(0);
  await person.has(birthday("Amma", 11, 1));
  await openCalendar(page);
  await expect(heading).toBeVisible();
  await expect(page.getByText("No other reminders coming up.")).toBeVisible();
  await dateBox(page, 12).click();
  await expect(page.getByText("Amma — today!")).toBeVisible();
  await expect(page.getByText("No other reminders coming up.")).toHaveCount(0);
});

for (const size of PHONES) {
  test(`at ${size.width}px, the next reminder stays above the month, and is not a button`, async ({ page, person }) => {
    await person.has(birthday("Amma", 11, 1), birthday("Appa", 12, 1));
    await openCalendar(page, size);
    const item = page.getByText("Amma — today!"); // also when today is chosen
    await expect(item).toBeVisible();
    await expect(page.locator(".coming-up li")).toHaveCount(1);
    await expect(page.locator(".coming-up button")).toHaveCount(0);
    const month = await monthTitle(page).boundingBox();
    expect((await item.boundingBox()).y).toBeLessThan(month.y);
  });
}

test("opening the calendar corrects wrong saved star dates", async ({ page, person }) => {
  const paati = star("Paati", "Thai", "Swathi");
  const right = ["2027-01-29", "2028-01-19", "2029-02-05", "2030-01-27", "2031-01-17"];
  await person.has({ ...paati, occurrences: ["2027-01-28", "2028-01-19"] });
  await openCalendar(page);
  await expect.poll(async () => (await person.saved())[0].occurrences).toEqual(right);
  expect((await person.saved())[0]).toMatchObject(paati); // and nothing else
});
