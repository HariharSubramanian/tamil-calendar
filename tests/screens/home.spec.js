// The home page, before signing in: its words, the calendar sheet, and its sizes.
import { button, expect, expectToFit, signIn, test } from "./helpers.js";
import { openGoogle, replaceGoogle } from "./fakeGoogle.js";

const ORDINARY = "2026-12-28";
const LONG_NAMES = ["2026-09-30", "2026-12-15", "2026-12-18"];

const setMoment = (page, moment) => page.clock.setFixedTime(`${moment}+05:30`);
const setDay = (page, iso) => setMoment(page, `${iso}T10:00:00`);
// Comes back to an open page on another day.
async function comeBackOn(page, iso) {
  await setDay(page, iso);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}
async function openHome(page, iso = ORDINARY) {
  await setDay(page, iso);
  await page.goto("/");
  await expect(button(page, "Sign in with Google")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
const sheet = (page) => page.getByRole("img", { name: /^Today is / });

test("the words are right, and a screen reader hears them once", async ({ page }) => {
  await openHome(page);
  await expect(page.getByRole("main")).toMatchAriaSnapshot(`
    - main:
      - paragraph: நினைவூட்டல்கள்
      - paragraph: Ninaivootal
      - img "Today is Monday, 28 December 2026, Margazhi 13, Magham star."
      - 'img "An example: Amma’s birthday."'
      - heading "Never miss a birthday" [level=1]
      - paragraph: இனி எந்தப் பிறந்தநாளும் மறக்காது
      - paragraph: Birthday, Tamil star birthday and anniversary reminders, every year.
      - button "Sign in with Google"
      - paragraph: Google கணக்கு மூலம் உள்நுழையவும்
      - alert
      - list:
        - listitem:
          - heading "Birthdays and anniversaries" [level=2]
          - paragraph: பிறந்தநாள், திருமண நாள்
          - paragraph: See the age or years each time
        - listitem:
          - heading "Tamil star birthdays" [level=2]
          - paragraph: நட்சத்திரப் பிறந்தநாள்
          - paragraph: We find the English date for you
        - listitem:
          - heading "An email that morning" [level=2]
          - paragraph: அன்று காலையில் மின்னஞ்சல்
          - paragraph: So you can wish them in time
      - link "Your privacy · உங்கள் தனியுரிமை"
  `);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  expect(await sheet(page).innerText()).toBe(
    ["December 2026", "Monday", "28", "மார்கழி 13", "மகம் நட்சத்திரம்"].join("\n"),
  );
  await expect(page.locator(".today-card")).toHaveText(
    "அம்மாவின் பிறந்தநாள்Example · Amma’s birthday",
  );
});

test("Tamil words are marked as Tamil, and no words are too small or too bold", async ({ page }) => {
  await openHome(page);
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [900, 650], [1280, 672]]) {
    await page.setViewportSize({ width, height });
    const wrong = await page.evaluate(() => {
      const found = [];
      const all = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
      while (all.nextNode()) {
        const { data, parentElement: e } = all.currentNode;
        const { fontSize, fontWeight } = getComputedStyle(e);
        if (/[\u0b80-\u0bff]/.test(data) && !e.closest('[lang="ta"]')) found.push(`not Tamil: ${data}`);
        if (parseFloat(fontSize) < 13) found.push(`${fontSize}: ${data}`);
        if (Number(fontWeight) > 600) found.push(`weight ${fontWeight}: ${data}`);
      }
      return found;
    });
    expect(wrong, `${width}px`).toEqual([]);
  }
});

test("the sheet agrees with the calendar page", async ({ page }, testInfo) => {
  const DATES = [
    ORDINARY,
    ...LONG_NAMES,
    "2026-12-16", // the first of Margazhi
    "2027-01-14", // the last of Margazhi
    "2027-01-15",
    "2027-04-14",
    "2028-02-29",
  ];
  const words = {};
  await openHome(page);
  for (const iso of DATES) {
    await comeBackOn(page, iso);
    await expect(page.locator(".today-number")).toHaveText(String(Number(iso.slice(8))));
    const [month, weekday, day, tamil, star] = (await sheet(page).innerText()).split("\n");
    words[iso] = `${weekday}, ${day} ${month}|${tamil} · ${star.replace(" நட்சத்திரம்", "")}`;
  }
  expect(words["2026-12-15"]).toContain("|கார்த்திகை 29 · ");
  expect(words["2026-12-18"]).toContain(" · உத்திரட்டாதி");

  await signIn(page, `sheet-${testInfo.project.name}-${Date.now()}`);
  for (const iso of DATES) {
    await setDay(page, iso);
    await page.goto("/calendar");
    const [date, tamil] = words[iso].split("|");
    const chosen = page.locator(".calendar-day");
    await expect(chosen.getByText(date)).toBeVisible();
    await expect(chosen.getByText(tamil, { exact: true })).toBeVisible();
  }
});

test("the sheet changes at midnight by itself", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-31T23:59:30+05:30") });
  await page.goto("/");
  const words = (text) => expect.poll(() => sheet(page).innerText()).toContain(text);
  await words("December 2026\nThursday\n31\nமார்கழி 16");
  await page.clock.runFor(61_000);
  await words("January 2027\nFriday\n1\nமார்கழி 17");
  await expect(sheet(page)).toHaveAccessibleName(/^Today is Friday, 1 January 2027, Margazhi 17, /);
});

test("without a Tamil date, only those lines are missing", async ({ page }) => {
  await replaceGoogle(page);
  // Only src/utils/starDate.js reads dates such as "2026-12-28" this way.
  await page.addInitScript(() => {
    const parse = Date.parse;
    Date.parse = (text) => {
      if (/^\d{4}-\d\d-\d\d$/.test(text)) throw new Error("No Tamil date in this test");
      return parse(text);
    };
  });
  await openHome(page);
  expect(await sheet(page).innerText()).toBe("December 2026\nMonday\n28");
  await expect(sheet(page)).toHaveAccessibleName("Today is Monday, 28 December 2026.");
  await expectToFit(page);
  await openGoogle(page); // the button still works
});

for (const iso of [ORDINARY, ...LONG_NAMES]) {
  test(`on ${iso}, the button shows without scrolling and nothing is covered`, async ({ page }) => {
    await openHome(page, iso);
    for (const [width, height, sheetWidth, buttonHeight] of [
      [320, 568, 150, 50],
      [360, 640, 150, 50],
      [390, 844, 176, 56],
      [768, 1024, 220, 56],
      [900, 650, 270, 56],
      [1024, 768, 270, 56],
      [1280, 672, 270, 56],
    ]) {
      await test.step(`${width}x${height}`, async () => {
        await page.setViewportSize({ width, height });
        const found = await page.evaluate(() => {
          const get = (selector) => document.querySelector(selector);
          const edges = (selector) => get(selector).getBoundingClientRect();
          const words = document.createRange();
          words.selectNodeContents(get(".today-month"));
          const signIn = edges(".home-button");
          return {
            scrolled: scrollY,
            top: signIn.top,
            bottom: signIn.bottom,
            buttonHeight: signIn.height,
            sheetWidth: get(".today-sheet").offsetWidth,
            page: document.documentElement.scrollHeight,
            ringBottom: Math.max(
              ...[...document.querySelectorAll(".today-ring")].map((e) => e.getBoundingClientRect().bottom),
            ),
            monthTop: words.getBoundingClientRect().top,
            starBottom: edges(".today-star").bottom,
            cardTop: edges(".today-card").top,
          };
        });
        expect(found.scrolled).toBe(0);
        expect(found.top).toBeGreaterThan(0);
        expect(found.bottom).toBeLessThanOrEqual(height);
        expect(found.buttonHeight).toBe(buttonHeight);
        expect(found.sheetWidth).toBe(sheetWidth);
        expect(found.ringBottom).toBeLessThanOrEqual(found.monthTop);
        expect(found.starBottom).toBeLessThanOrEqual(found.cardTop);
        if (iso === ORDINARY && [390, 1280].includes(width)) {
          expect(found.page, "the whole page fits").toBeLessThanOrEqual(height);
        }
      });
    }
  });
}

test("the Tamil headline is on one line from 360px", async ({ page }) => {
  await openHome(page);
  const headline = page.getByText("இனி எந்தப் பிறந்தநாளும் மறக்காது", { exact: true });
  for (const height of [640, 844]) {
    for (const width of [360, 381, 389, 390, 412]) {
      await page.setViewportSize({ width, height });
      const lines = await headline.evaluate(
        (e) => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight),
      );
      expect(lines, `${width}x${height}`).toBeCloseTo(1, 1);
    }
  }
});

test("nothing scrolls sideways at any width", async ({ page }) => {
  await openHome(page, "2026-12-18");
  const widths = [340, 341, 380, 381, 599, 600, 899, 900, 1099, 1100];
  for (let width = 260; width <= 1500; width += 20) widths.push(width);
  for (const height of [640, 900]) {
    for (const width of widths) {
      await page.setViewportSize({ width, height });
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(wide, `${width}x${height}`).toBeLessThanOrEqual(width);
    }
  }
});
