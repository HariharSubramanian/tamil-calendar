// The Today button from far away: several pages, one after another, on the way to
// today's month. One page, and the button itself, are in todayButton.spec.js.
import { birthday, button, dateBox, drag, expect, expectToFit, menuLink, test } from "./helpers.js";
import { ARROW, EFFECTS, copy, expectEnded, openCalendar, showsMonth } from "./heldEffects.js";

const DELAY = 90;
const AWAY = [1, 2, 3, 4, 48];
const SIZES = [{ width: 390, height: 844 }, { width: 1280, height: 672 }];
const SHADOW = { light: "rgba(0, 0, 0, 0.2) 0px 0px 28px 4px", dark: "rgba(0, 0, 0, 0.8) 0px 0px 28px 4px" };

test.use({ hasTouch: true, contextOptions: { reducedMotion: "no-preference" } });

// Many months away, without an effect.
async function goAway(page, months) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(async ([title, times]) => {
    for (let i = 0; i < times; i++) {
      document.querySelector(`[title="${title}"]`).click();
      await new Promise((resolve) => setTimeout(resolve));
    }
  }, [months > 0 ? "Next month" : "Previous month", Math.abs(months)]);
  const there = new Date(2027, months, 1);
  await showsMonth(page, `${there.toLocaleString("en", { month: "long" })} ${there.getFullYear()}`);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => (window.effects = []));
}

// Every page on screen: what it shows, and how it moves.
const lookAtPages = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".month-sheets > *")].map((sheet, i) => {
      const own = window.effects.filter((e) => e.animation.effect.target === sheet);
      const moves = own.find((e) => e.frames.length > 1 && e.frames.some((f) => /\(/.test(f.transform) && !("opacity" in f)));
      return {
        isReal: i === 0,
        blanks: [...sheet.children].filter((c) => !c.childElementCount).length,
        numbers: [...sheet.querySelectorAll(".day-number")].map((e) => Number(e.textContent)),
        extras: sheet.querySelectorAll(".day-dots, .day-name, .day-tamil, .day-month, [aria-pressed=true]").length,
        z: Number(getComputedStyle(sheet).zIndex) || 0,
        hidden: sheet.getAttribute("aria-hidden") === "true" && sheet.hasAttribute("inert"),
        reachable: [...sheet.querySelectorAll("*")].filter((e) => e.tabIndex >= 0).length,
        delay: moves?.timing.delay ?? null,
        timing: moves && { duration: moves.timing.duration, easing: moves.timing.easing },
        transforms: moves?.frames.map((f) => f.transform),
      };
    }),
  );

const monthOf = (offset) => {
  const first = new Date(2027, offset, 1);
  const days = new Date(2027, offset + 1, 0).getDate();
  return { blanks: first.getDay(), numbers: Array.from({ length: days }, (_, i) => i + 1) };
};

for (const mode of ["light", "dark"]) {
  test.describe(`in ${mode} mode`, () => {
    test.use({ colorScheme: mode });
    test.beforeEach(async ({ person }) => {
      await person.has(birthday("Amma", 15, 1), birthday("Appa", 10, 12), birthday("Akka", 2, 2));
    });

    for (const { width, height } of SIZES) {
      for (const [name, effect] of Object.entries(EFFECTS)) {
        test(`${name} at ${width}px: the right pages, in the right order`, async ({ page }) => {
          await page.setViewportSize({ width, height });
          await openCalendar(page, { effect: name });
          const fixed = () =>
            page.locator(".month-row").evaluate((e) => {
              const { x, y, width, height } = e.getBoundingClientRect();
              return [x, y, width, height, document.querySelector(".month-title").getBoundingClientRect().y];
            });
          const before = await fixed();
          const boxHeight = () => page.locator(".month-sheets").evaluate((e) => e.getBoundingClientRect().height);

          for (const months of [...AWAY, ...AWAY.map((n) => -n)]) {
            await test.step(`${months} months away`, async () => {
              await goAway(page, months);
              const oldHeight = await boxHeight();
              await button(page, "Today").click();
              await showsMonth(page, "January 2027"); // once, straight away
              const isNext = months < 0;
              const count = Math.min(Math.abs(months), 4);
              const total = effect.ms + DELAY * (count - 1);

              // The real page is first on the page; the others in the order they move.
              const all = await lookAtPages(page);
              expect(all).toHaveLength(count + 1);
              const [real, old, ...between] = all;
              expect(real).toMatchObject({ isReal: true, hidden: false, ...monthOf(0) });
              expect(old).toMatchObject(monthOf(months));
              between.forEach((sheet, i) => {
                expect(sheet).toMatchObject({ ...monthOf(Math.sign(months) * (count - 1 - i)), extras: 0 });
              });
              for (const sheet of [old, ...between]) expect(sheet).toMatchObject({ hidden: true, reachable: 0 });

              const moving = isNext ? [old, ...between] : [...between, real];
              const still = isNext ? real : old;
              moving.forEach((sheet, i) => {
                expect(sheet.delay).toBe(i * DELAY);
                expect(sheet.timing).toEqual({ duration: effect.ms, easing: effect[isNext ? "next" : "previous"] });
                expect(sheet.transforms).toEqual(isNext ? effect.away : effect.away.toReversed());
                expect(sheet.z).toBe(isNext ? count - i : i + 1);
              });
              expect(still.delay).toBeNull();
              expect(still.z).toBe(0);

              // Shadows, the height and everything around, at several moments.
              const heights = [];
              for (const part of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 0.99]) {
                const ms = Math.round(total * part);
                await page.evaluate((t) => window.moveToTime(t), ms);
                heights.push(await boxHeight());
                const now = await page.evaluate(() => ({
                  overflow: getComputedStyle(document.querySelector(".month-sheets")).overflow,
                  sheets: [...document.querySelectorAll(".month-sheets > *")].map((e) => ({
                    z: Number(getComputedStyle(e).zIndex) || 0,
                    shadow: getComputedStyle(e).boxShadow,
                  })),
                  rings: document.querySelectorAll(".day-ringing").length,
                }));
                expect(now.overflow).toBe("hidden");
                expect(now.rings).toBe(0);
                const inOrder = now.sheets.filter((s) => s.z > 0).sort((a, b) => (isNext ? b.z - a.z : a.z - b.z));
                inOrder.forEach(({ shadow }, i) => {
                  const hasStarted = ms >= i * DELAY;
                  const hasLeft = isNext && ms >= i * DELAY + effect.ms;
                  const expected = count === 1 || (hasStarted && !hasLeft) ? SHADOW[mode] : "none";
                  expect(shadow, `page ${i + 1} at ${ms}ms`).toBe(expected);
                });
                expect(await fixed()).toEqual(before);
                await expectToFit(page);
              }

              await page.evaluate(() => window.finishAll());
              await expect(page.locator(".day-ringing")).toHaveCount(1); // only now
              await expect(copy(page)).toHaveCount(0);
              const newHeight = await boxHeight();
              expect(heights[0]).toBeCloseTo(oldHeight, 0);
              const way = Math.sign(newHeight - oldHeight);
              heights.push(newHeight);
              for (let i = 1; i < heights.length; i++) {
                expect((heights[i] - heights[i - 1]) * way).toBeGreaterThanOrEqual(-0.1);
              }
              const sizes = await page.evaluate(
                () => window.effects.filter((e) => e.what === "sheets").map((e) => e.timing.duration),
              );
              expect(sizes).toEqual([total]);
              await page.evaluate(() => window.finishAll());
              await expectEnded(page);
            });
          }
        });
      }

      for (const months of [48, -48]) {
        test(`at ${width}px, ${months} months away: anything else ends it halfway`, async ({ page }) => {
          await page.setViewportSize({ width, height });
          await openCalendar(page);
          const place = await dateBox(page, 20).boundingBox();
          const sheets = await page.locator(".month-sheets").boundingBox();
          const halfway = async () => {
            await page.goto("/calendar");
            await showsMonth(page, "January 2027");
            await goAway(page, months);
            await button(page, "Today").click();
            await expect(copy(page)).toHaveCount(4);
            await page.evaluate(() => window.moveToTime(315));
          };
          const oneMore = async (month) => {
            await showsMonth(page, month);
            await expect(copy(page)).toHaveCount(1); // the arrow's own page, and no other
            const top = await page.evaluate(() => {
              const pages = [...document.querySelectorAll(".month-sheets > *")];
              return pages.map((e) => [e.className, getComputedStyle(e).zIndex]);
            });
            expect(top.filter(([, z]) => z !== "auto")).toHaveLength(1);
            await page.evaluate(() => window.finishAll());
            await expectEnded(page);
          };

          await halfway();
          await page.touchscreen.tap(place.x + place.width / 2, place.y + place.height / 2);
          await expect(page.getByText("Wednesday, 20 January 2027")).toBeVisible();
          await expectEnded(page);

          await halfway();
          await button(page, ARROW.next).click();
          await oneMore("February 2027");

          await halfway();
          await button(page, ARROW.previous).click();
          await oneMore("December 2026");

          await halfway();
          const [x, y] = [sheets.x + sheets.width / 2, sheets.y + 80];
          await drag(page, [[x + 40, y], [x - 40, y]]);
          await oneMore("February 2027");

          await halfway();
          await menuLink(page, "Reminders").click();
          await expect(page.getByRole("heading", { name: "Reminders", exact: true })).toBeVisible();
          await expect(copy(page)).toHaveCount(0);
          expect(
            await page.evaluate(() => window.effects.filter((e) => e.animation.playState !== "idle").length),
          ).toBe(0);
        });
      }
    }

    test("it runs and ends by itself, and the arrows still move one page", async ({ page }) => {
      await openCalendar(page, { hold: false });
      for (const months of [48, -48]) {
        await goAway(page, months);
        await button(page, "Today").click();
        await expect(page.locator(".day-ringing")).toHaveCount(1);
        await expectEnded(page);
        await expect(page.locator(".day-today")).toBeFocused();
      }
      await page.evaluate(() => { window.hold = true; window.effects = []; });
      await button(page, ARROW.next).click();
      await expect(copy(page)).toHaveCount(1);
    });

    test("with No effect or less motion nothing moves, from any month", async ({ page }) => {
      for (const effect of ["none", "card"]) {
        await openCalendar(page, { effect });
        for (const months of [2, 48, -4]) {
          await goAway(page, months);
          if (effect === "card") await page.emulateMedia({ reducedMotion: "reduce" });
          await button(page, "Today").click();
          await showsMonth(page, "January 2027");
          expect(await page.evaluate(() => window.effects.length)).toBe(0);
          await expectEnded(page);
        }
      }
    });
  });
}
