// The Today button: how it looks, the effect and the ring when it is pressed, and where
// the keyboard focus goes.
import {
  addLink,
  birthday,
  button,
  dateBox,
  drag,
  expect,
  expectToFit,
  menuLink,
  test,
} from "./helpers.js";
import { expectGoodPage } from "./goodPage.js";
import {
  ARROW,
  EFFECTS,
  copy,
  expectEnded,
  openCalendar,
  showsMonth,
  started,
} from "./heldEffects.js";

const SIZES = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 900, height: 700 },
  { width: 1280, height: 672 },
];
const LOOK = {
  light: { text: "rgb(44, 107, 166)", card: "rgb(255, 255, 255)", border: "rgb(122, 128, 138)" },
  dark: { text: "rgb(140, 192, 238)", card: "rgb(24, 34, 45)", border: "rgb(125, 138, 152)" },
};
const setDay = (page, iso) => page.clock.setFixedTime(`${iso}T10:00:00+05:30`);
const today = (page) => button(page, "Today");
const todaysDate = (page) => page.locator(".month-dates:not(.month-copy) .day-today");
const ring = (page) => page.locator(".day-ringing");
const finish = (page) => page.evaluate(() => window.finishAll());
const effects = (page) =>
  page.evaluate(() => window.effects.map(({ what, frames, timing }) => ({ what, frames, timing })));
const clearList = (page) => page.evaluate(() => (window.effects = []));
// Many months away without an effect.
async function goAway(page, months) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const arrow = button(page, months > 0 ? ARROW.next : ARROW.previous);
  for (let i = 0; i < Math.abs(months); i++) await arrow.click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(await started(page)).toBe(0);
}

test.use({ hasTouch: true, contextOptions: { reducedMotion: "no-preference" } });

for (const mode of ["light", "dark"]) {
  test.describe(`in ${mode} mode`, () => {
    test.use({ colorScheme: mode });
    const look = LOOK[mode];
    test.beforeEach(async ({ person }) => {
      await person.has(birthday("Amma", 15, 1), birthday("Akka", 2, 6));
    });

    for (const [day, iso] of [["5", "2027-01-05"], ["28", "2027-01-28"]]) {
      test(`on the ${day}th, it looks right and moves nothing`, async ({ page }) => {
        await setDay(page, iso);
        for (const size of SIZES) {
          await page.setViewportSize(size);
          await openCalendar(page, { effect: "none" });
          await expect(today(page)).toHaveCount(0);
          const name = async () => {
            const box = await page.locator(".month-title").boundingBox();
            return [Math.round(box.x + box.width / 2), box.y];
          };
          const before = await name();
          const add = await addLink(page).boundingBox();
          await dateBox(page, 12).click();
          expect(await name()).toEqual(before);
          expect(await addLink(page).boundingBox()).toEqual(add);

          await expect(today(page)).toHaveAccessibleName("Today");
          await expect(today(page)).toHaveCSS("color", look.text);
          await expect(today(page)).toHaveCSS("background-color", look.card);
          await expect(today(page)).toHaveCSS("border-top-color", look.border);
          await expect(today(page)).toHaveCSS("border-radius", "10px");
          await expect(today(page)).toHaveCSS("font-size", "14px");
          await expect(today(page)).toHaveCSS("font-weight", "600");
          await expect(addLink(page)).toHaveCSS("background-color", "rgb(44, 107, 166)");
          const box = await today(page).boundingBox();
          expect(box.height).toBe(44);

          const picture = today(page).locator("svg");
          await expect(picture).toHaveAttribute("aria-hidden", "true");
          await expect(picture.locator("text")).toHaveText(day);
          const { icon, number, stroke, oneLine } = await picture.evaluate((svg) => {
            const size = (e) => {
              const { width, height, left, right, top, bottom } = e.getBoundingClientRect();
              return { width, height, left, right, top, bottom };
            };
            const word = document.createRange();
            word.selectNodeContents(svg.nextSibling);
            const text = svg.querySelector("text");
            return {
              icon: size(svg),
              number: size(text),
              stroke: getComputedStyle(svg.querySelector("rect")).stroke,
              oneLine: word.getClientRects().length === 1,
              font: getComputedStyle(text).fontSize,
            };
          });
          expect([icon.width, icon.height]).toEqual([22, 23]);
          expect(stroke).toBe(look.text);
          expect(oneLine).toBe(true);
          expect(number.left).toBeGreaterThan(icon.left + 1.6);
          expect(number.right).toBeLessThan(icon.right - 1.6);
          expect(Math.abs(number.left + number.right - icon.left - icon.right)).toBeLessThan(1);
          if (size.width < 900) {
            const title = await page.getByRole("heading", { name: "Calendar" }).boundingBox();
            expect(title.x + title.width).toBeLessThan(box.x);
            expect(box.x + box.width).toBeLessThan(add.x);
          }
          await expectGoodPage(page);
        }
      });
    }

    for (const width of [260, 280, 300, 309, 310, 320]) {
      test(`at ${width}px, Today and + Add both fit and can be tapped`, async ({ page }) => {
        await page.setViewportSize({ width, height: 640 });
        await setDay(page, "2027-01-28");
        await openCalendar(page, { effect: "none" });
        await dateBox(page, 12).click();
        // Only the word below 310px.
        await expect(today(page).locator("svg")).toBeVisible({ visible: width >= 310 });
        await expect(today(page)).toHaveAccessibleName("Today");
        // Nothing goes off the edge. At 260px "+ Add" uses some of the page's side margin,
        // as in v1.5.5, which expectGoodPage does not allow.
        await expectToFit(page);
        if (width >= 280) await expectGoodPage(page);
        const box = await today(page).boundingBox();
        const add = await addLink(page).boundingBox();
        const title = await page.getByRole("heading", { name: "Calendar" }).boundingBox();
        expect(title.x + title.width).toBeLessThan(box.x);
        expect(box.x + box.width).toBeLessThan(add.x);
        expect(add.x + add.width).toBeLessThanOrEqual(width >= 280 ? width - 16 : width);
        for (const { width: w, height: h } of [box, add]) expect(Math.min(w, h)).toBeGreaterThanOrEqual(44);

        // Choosing the 12th brings Today back, and "+ Add" to the place measured above.
        const chooseThe12th = async () => {
          await dateBox(page, 12).click();
          await expect(page.getByText("Tuesday, 12 January 2027")).toBeVisible();
          await expect(today(page)).toBeVisible();
        };
        // Real taps, near both ends of each button.
        for (const x of [box.x + 4, box.x + box.width - 4]) {
          await page.touchscreen.tap(x, box.y + box.height / 2);
          await expect(today(page)).toHaveCount(0);
          await expect(page.getByText("Thursday, 28 January 2027")).toBeVisible();
          await chooseThe12th();
        }
        for (const x of [add.x + 4, add.x + add.width - 4]) {
          await page.touchscreen.tap(x, add.y + add.height / 2);
          await expect(page).toHaveURL("/reminders/add");
          // The address changes first. Until the page itself is there, the old calendar is
          // still showing, and pressing the 12th again there would unchoose it.
          await expect(page.getByRole("heading", { name: "Add a Reminder" })).toBeVisible();
          await page.goBack();
          await showsMonth(page, "January 2027");
          await chooseThe12th();
        }
      });
    }

    for (const [name, effect] of Object.entries(EFFECTS)) {
      test(`${name}: one page from the month beside it, the right way round, and then the ring`, async ({ page }) => {
        await openCalendar(page, { effect: name });
        for (const months of [1, -1]) { // further away: todayPages.spec.js
          await clearList(page);
          await goAway(page, months);
          await today(page).click();
          await showsMonth(page, "January 2027");
          const isNext = months < 0; // from an earlier month, forward in time
          const all = await effects(page);
          expect(all.filter((e) => e.what === "sheets")).toHaveLength(1);
          expect(all.filter((e) => e.what === "ring")).toHaveLength(0); // not yet
          const [top] = all.filter((e) => e.what === (isNext ? "copy" : "dates"));
          expect(top.frames.map((f) => f.transform)).toEqual(isNext ? effect.away : effect.away.toReversed());
          expect(top.timing).toMatchObject({ duration: effect.ms, easing: effect[isNext ? "next" : "previous"] });
          await expect(page.locator(".month-top")).toHaveClass(isNext ? /month-copy/ : /^((?!month-copy).)*$/);
          await expect(ring(page)).toHaveCount(0);
          await expect(todaysDate(page)).toBeFocused();

          await finish(page);
          await expect(ring(page)).toHaveCount(1);
          await expect(copy(page)).toHaveCount(0);
          const rings = (await effects(page)).filter((e) => e.what === "ring");
          expect(rings).toEqual([
            {
              what: "ring",
              frames: [
                { boxShadow: `0 0 0 0 ${mode === "light" ? "#2c6ba6" : "#8cc0ee"}` },
                { boxShadow: "0 0 0 12px transparent" },
              ],
              timing: { duration: 700, easing: "ease-out" },
            },
          ]);
          await finish(page);
          await expectEnded(page);
          await expect(todaysDate(page)).toBeFocused();
          await expect(todaysDate(page)).toHaveCSS("box-shadow", "none");
        }
      });
    }

    test("the effect and the ring run and end by themselves", async ({ page }) => {
      await openCalendar(page, { hold: false });
      await goAway(page, 3);
      await today(page).click();
      await expect(ring(page)).toHaveCount(1);
      await expect(ring(page)).toHaveCount(0);
      await expectEnded(page);
      expect((await effects(page)).filter((e) => e.what === "ring")).toHaveLength(1);
      await expect(today(page)).toHaveCount(0);
      await expect(todaysDate(page)).toBeFocused();
    });

    test("in this month there is only the ring, straight away", async ({ page }) => {
      await openCalendar(page);
      await dateBox(page, 20).click();
      await today(page).click();
      expect((await effects(page)).map((e) => e.what)).toEqual(["ring"]);
      await expect(copy(page)).toHaveCount(0);
      await expect(page.getByText("Monday, 11 January 2027")).toBeVisible();
      await expect(todaysDate(page)).toBeFocused();
      await finish(page);
      await expectEnded(page);
    });

    for (const still of ["No effect", "less motion"]) {
      test(`with ${still} nothing moves, and the focus is on today`, async ({ page }) => {
        await openCalendar(page, { effect: still === "No effect" ? "none" : "book" });
        await goAway(page, 2);
        if (still === "less motion") await page.emulateMedia({ reducedMotion: "reduce" });
        await today(page).click();
        await showsMonth(page, "January 2027");
        await expect(todaysDate(page)).toBeFocused();
        await dateBox(page, 20).click();
        await today(page).click();
        await expect(todaysDate(page)).toBeFocused();
        expect(await started(page)).toBe(0);
        await expectEnded(page);
      });
    }

    // Sundays and Saturdays, in the first, a middle and the last week.
    for (const iso of ["2027-01-02", "2027-01-10", "2027-01-16", "2027-01-31", "2027-05-01", "2027-08-01"]) {
      test(`on ${iso} the whole ring is seen, over the dates beside it`, async ({ page, person }) => {
        const [, month, day] = iso.split("-").map(Number);
        // The dates beside it have a background, which must not cover the ring.
        await person.has(
          ...[-8, -7, -6, -1, 1, 6, 7, 8].map((n) => day + n).filter((n) => n > 0 && n < 32)
            .map((n) => birthday(`R${n}`, n, month)),
        );
        await setDay(page, iso);
        for (const size of [{ width: 320, height: 900 }, { width: 390, height: 844 }, { width: 900, height: 700 }, { width: 1280, height: 672 }]) {
          await page.setViewportSize(size);
          await openCalendar(page);
          await dateBox(page, day === 20 ? 21 : 20).click();
          await today(page).click();
          await expect(ring(page)).toHaveCount(1);
          await page.evaluate(() => window.moveTo(0.3));
          const b = await todaysDate(page).boundingBox();
          const shot = async () => (await page.screenshot({ animations: "allow" })).toString("base64");
          const during = await shot();
          await finish(page);
          await expectEnded(page);
          const after = await shot();
          // 3px outside the middle of each side.
          const points = [
            [b.x - 3, b.y + b.height / 2],
            [b.x + b.width + 3, b.y + b.height / 2],
            [b.x + b.width / 2, b.y - 3],
            [b.x + b.width / 2, b.y + b.height + 3],
          ];
          const changes = await page.evaluate(async ([pictures, points]) => {
            const colours = [];
            for (const png of pictures) {
              const image = new Image();
              image.src = `data:image/png;base64,${png}`;
              await image.decode();
              const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
              const pen = canvas.getContext("2d");
              pen.drawImage(image, 0, 0);
              const scale = image.width / innerWidth;
              colours.push(points.map(([x, y]) => [...pen.getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data]));
            }
            return points.map((_, i) =>
              Math.max(...[0, 1, 2].map((c) => Math.abs(colours[0][i][c] - colours[1][i][c]))),
            );
          }, [[during, after], points]);
          for (const change of changes) expect(change, `${size.width}px: ${changes}`).toBeGreaterThan(20);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        }
      });
    }

    for (const moment of ["effect", "ring"]) {
      test(`during the ${moment}, everything else works straight away`, async ({ page }) => {
        await openCalendar(page);
        const press = async () => {
          await goAway(page, 1);
          await clearList(page);
          await today(page).click();
          await expect(copy(page)).toHaveCount(1);
          if (moment === "ring") {
            await finish(page);
            await expect(ring(page)).toHaveCount(1);
          }
          await page.evaluate(() => window.moveTo(0.4));
        };
        const reopen = async () => {
          await page.goto("/calendar");
          await showsMonth(page, "January 2027");
        };
        const oneMove = async () => {
          await expect(ring(page)).toHaveCount(0);
          await expect(copy(page)).toHaveCount(1);
          await finish(page);
          await expectEnded(page); // and no ring comes after an arrow
        };

        await press();
        await button(page, ARROW.next).click();
        await showsMonth(page, "February 2027");
        await oneMove();

        await reopen();
        await press();
        const dates = await page.locator(".month-sheets").boundingBox();
        const [x, y] = [dates.x + dates.width / 2, dates.y + 80];
        await drag(page, [[x - 40, y], [x + 40, y]]);
        await showsMonth(page, "December 2026");
        await oneMove();

        // The date that is under the finger when everything stands still.
        await reopen();
        const place = await dateBox(page, 20).boundingBox();
        await press();
        const count = await started(page);
        await page.touchscreen.tap(place.x + place.width / 2, place.y + place.height / 2);
        await expect(page.getByText("Wednesday, 20 January 2027")).toBeVisible();
        await expectEnded(page);
        expect(await started(page)).toBe(count);

        await reopen();
        await press();
        await menuLink(page, "Reminders").click();
        await expect(page.getByRole("heading", { name: "Reminders", exact: true })).toBeVisible();
        expect(
          await page.evaluate(() => window.effects.filter((e) => e.animation.playState !== "idle").length),
        ).toBe(0);
      });
    }

    test("with the keyboard, the focus goes to today without scrolling", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 420 });
      await setDay(page, "2027-01-30"); // far down the page
      await openCalendar(page);
      await goAway(page, 2);
      await page.evaluate(() => window.scrollTo(0, 0));
      await today(page).focus();
      await page.keyboard.press("Enter");
      await showsMonth(page, "January 2027");
      await expect(todaysDate(page)).toBeFocused();
      await expect(todaysDate(page)).toHaveAccessibleName("Saturday, 30 January 2027");
      await finish(page);
      await expect(ring(page)).toHaveCount(1);
      await finish(page);
      await expectEnded(page);
      await expect(todaysDate(page)).toBeFocused();
      expect(await todaysDate(page).evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe("none");
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await page.keyboard.press("Tab"); // goes on from there
      await expect(dateBox(page, 31)).toBeFocused();
    });

    test("the number changes at midnight, without an effect or a ring", async ({ page }) => {
      await setDay(page, "2027-01-09");
      await openCalendar(page);
      await dateBox(page, 20).click();
      const number = today(page).locator("svg text");
      await expect(number).toHaveText("9");
      const focused = () => page.evaluate(() => document.activeElement.getAttribute("aria-label"));
      const before = await focused();
      await setDay(page, "2027-01-10");
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(number).toHaveText("10");
      expect(await started(page)).toBe(0);
      expect(await focused()).toBe(before);

      // A new day during the ring ends it.
      await today(page).click();
      await expect(ring(page)).toHaveCount(1);
      await setDay(page, "2027-01-11");
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(page.getByText("Monday, 11 January 2027")).toBeVisible();
      await expectEnded(page);
    });
  });
}
