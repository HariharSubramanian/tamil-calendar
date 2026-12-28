// The effect when the calendar changes month. The other tests ask for less motion, so
// this is the only file where it runs. Most tests hold it still, to look at one moment.
import {
  birthday,
  button,
  dateBox,
  drag,
  expect,
  expectToFit,
  menuLink,
  test,
} from "./helpers.js";

const card = "cubic-bezier(.35,.15,.2,1)";
const tear = "cubic-bezier(.4,0,.6,1)";
// How the old month leaves, exactly as it was asked for.
const EFFECTS = {
  card: {
    ms: 360, origin: "100% 0", next: card, previous: card,
    away: ["none", "translateX(-106%) rotate(-1.5deg)"],
  },
  book: {
    ms: 420, origin: "0 50%", folds: true,
    next: "cubic-bezier(.45,0,.8,.6)", previous: "cubic-bezier(.2,.4,.4,1)",
    away: ["rotateY(0deg)", "rotateY(95deg)"],
  },
  wall: {
    ms: 380, origin: "50% 0", folds: true,
    next: "cubic-bezier(.4,0,.8,.7)", previous: "cubic-bezier(.2,.3,.4,1)",
    away: ["rotateX(0deg)", "rotateX(-90deg)"],
  },
  tear: {
    ms: 400, origin: "0 0", next: tear, previous: tear,
    away: ["none", "translate(-1%,1%) rotate(3deg)", "translate(-112%,38%) rotate(-9deg)"],
    offsets: [0, 0.25, 1],
  },
};
const MODES = {
  light: { page: "rgb(255, 255, 255)", edge: "rgb(229, 231, 235)" },
  dark: { page: "rgb(16, 23, 31)", edge: "rgb(125, 138, 152)" },
};
const ARROW = { next: "›", previous: "‹" };
const MONTH = { next: "February 2027", previous: "December 2026" };

test.use({ hasTouch: true, contextOptions: { reducedMotion: "no-preference" } });

const showsMonth = (page, name) => expect(page.locator(".month-title")).toHaveText(name);
const copy = (page) => page.locator(".month-copy");
const started = (page) => page.evaluate(() => window.effects.length);

// Writes down every effect. With `hold`, each one stops at its start.
async function openCalendar(page, { effect, hold = true, path = "/calendar" } = {}) {
  await page.addInitScript(([effect, hold]) => {
    if (effect) localStorage.setItem("ninaivootal-month-effect", effect);
    window.effects = [];
    window.hold = hold;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, timing) {
      const animation = animate.call(this, frames, timing);
      const isCopy = this.classList.contains("month-copy");
      const what = this.classList.contains("month-sheets") ? "sheets" : isCopy ? "copy" : "dates";
      window.effects.push({ what, frames, timing, animation });
      if (window.hold) animation.pause();
      return animation;
    };
    // Every held effect, at one moment between 0 and 1.
    window.moveTo = (part) => {
      for (const a of document.getAnimations()) a.currentTime = part * a.effect.getTiming().duration;
    };
    window.finishAll = () => document.getAnimations().forEach((a) => a.finish());
  }, [effect, hold]);
  await page.goto(path);
  await expect(page.locator(".month-title")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

// Nothing is left of an effect.
async function expectEnded(page) {
  await expect(copy(page)).toHaveCount(0);
  expect(
    await page.evaluate(() => {
      const sheets = document.querySelector(".month-sheets");
      const dates = sheets.firstElementChild;
      return {
        children: sheets.childElementCount,
        classes: [sheets.className, dates.className],
        style: dates.getAttribute("style") || "",
        overflow: getComputedStyle(sheets).overflow,
        transform: getComputedStyle(dates).transform,
        running: sheets.getAnimations({ subtree: true }).length,
      };
    }),
  ).toEqual({
    children: 1,
    classes: ["month-sheets", "month-dates"],
    style: "",
    overflow: "visible",
    transform: "none",
    running: 0,
  });
}

// Where the month name (its middle, because names have different lengths) and the days
// of the week are.
const headings = (page) =>
  page.evaluate(() => {
    const name = document.querySelector(".month-title").getBoundingClientRect();
    return [
      [Math.round(name.x + name.width / 2), name.top, name.bottom],
      ...[...document.querySelectorAll(".month-row, .month-row > *")].map((e) => {
        const { x, y, width, height } = e.getBoundingClientRect();
        return [x, y, width, height];
      }),
    ];
  });

for (const mode of ["light", "dark"]) {
  test.describe(`in ${mode} mode`, () => {
    test.use({ colorScheme: mode });
    test.beforeEach(async ({ person }) => {
      await person.has(birthday("Amma", 15, 1), birthday("Appa", 10, 2), birthday("Akka", 2, 6));
    });

    for (const [name, effect] of Object.entries(EFFECTS)) {
      for (const way of ["next", "previous"]) {
        test(`${name}, ${way} month: moves as it should, inside the dates`, async ({ page }) => {
          await openCalendar(page, { effect: name });
          expect(await started(page)).toBe(0); // none when the calendar opens
          const before = await headings(page);
          const rows = (which) =>
            page.evaluate((s) => document.querySelector(s).getBoundingClientRect().height, which);
          const oldHeight = await rows(".month-dates");
          await button(page, ARROW[way]).click();
          await showsMonth(page, MONTH[way]);

          const isNext = way === "next";
          const all = await page.evaluate(() =>
            window.effects.map(({ what, frames, timing }) => ({ what, frames, timing })),
          );
          for (const { timing } of all) {
            expect(timing).toMatchObject({ duration: effect.ms, easing: effect[way] });
          }
          const top = isNext ? "copy" : "dates";
          const moving = all.filter((a) => a.what === top);
          const transforms = moving[0].frames.map((f) => f.transform);
          expect(transforms).toEqual(isNext ? effect.away : effect.away.toReversed());
          if (effect.offsets) {
            expect(moving[0].frames.map((f) => f.offset)).toEqual(isNext ? [0, 0.25, 1] : [0, 0.75, 1]);
          }
          // Only the folding ones darken, and only in light mode.
          const darkens = effect.folds && mode === "light";
          expect(moving).toHaveLength(darkens ? 2 : 1);
          if (darkens) {
            const filters = ["brightness(1)", "brightness(.9)"];
            expect(moving[1].frames.map((f) => f.filter)).toEqual(isNext ? filters : filters.toReversed());
          }
          // Only the card stack moves the month below.
          const under = all.filter((a) => a.what === (isNext ? "dates" : "copy"));
          const arrives = [{ transform: "translateX(8%)", opacity: 0.8 }, { transform: "none", opacity: 1 }];
          expect(under.map((a) => a.frames)).toEqual(
            name === "card" ? [isNext ? arrives : arrives.toReversed()] : [],
          );

          // The height goes from the one month's to the other's.
          const newHeight = await rows(isNext ? ".month-dates:not(.month-copy)" : ".month-copy");
          await page.evaluate(() => window.moveTo(0));
          expect(await rows(".month-sheets")).toBeCloseTo(oldHeight, 0);
          if (isNext) expect(newHeight).toBeGreaterThan(0);

          for (const part of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 0.999]) {
            await page.evaluate((p) => window.moveTo(p), part);
            const now = await page.evaluate(() => {
              const sheets = document.querySelector(".month-sheets");
              const top = document.querySelector(".month-top");
              const box = sheets.getBoundingClientRect();
              const style = getComputedStyle(top);
              return {
                overflow: getComputedStyle(sheets).overflow,
                belowDays: box.top >= document.querySelector(".month-row").getBoundingClientRect().bottom,
                isCopy: top.classList.contains("month-copy"),
                sheets: document.querySelectorAll(".month-dates").length,
                look: [style.backgroundColor, style.outlineColor, style.outlineStyle, style.outlineWidth],
                shadow: style.boxShadow,
                perspective: getComputedStyle(sheets).perspective,
                // How far the moving dates stick out of the box around them.
                out: Math.max(
                  ...[...top.querySelectorAll(".day")].map((e) => {
                    const b = e.getBoundingClientRect();
                    return Math.max(box.left - b.left, b.right - box.right, box.top - b.top);
                  }),
                ),
              };
            });
            expect(now).toMatchObject({
              overflow: "hidden",
              belowDays: true,
              isCopy: isNext,
              sheets: 2,
              look: [MODES[mode].page, MODES[mode].edge, "solid", "1px"],
              perspective: effect.folds ? "2200px" : "none",
            });
            if (mode === "dark") expect(now.shadow).toBe("rgba(0, 0, 0, 0.8) 0px 0px 28px 4px");
            // Folding away from the viewer never makes anything bigger.
            if (effect.folds) expect(now.out, `at ${part}`).toBeLessThan(0.5);
            expect(await headings(page)).toEqual(before);
            await expectToFit(page);
          }

          // The copy is only a picture.
          await expect(copy(page)).toHaveAttribute("aria-hidden", "true");
          await expect(copy(page)).toHaveAttribute("inert", "");
          expect(
            await copy(page).locator("button").evaluateAll((all) => all.every((b) => b.tabIndex === -1)),
          ).toBe(true);
          await expect(button(page, ARROW[way])).toBeFocused();

          await page.evaluate(() => window.finishAll());
          await expectEnded(page);
          await showsMonth(page, MONTH[way]);
          await expect(button(page, ARROW[way])).toBeFocused();
          expect(await headings(page)).toEqual(before);
        });
      }
    }

    test("each one runs and ends by itself, in both directions", async ({ page }) => {
      for (const effect of Object.keys(EFFECTS)) {
        await page.goto("/settings");
        await page.getByLabel("When the month changes").selectOption(effect);
        await openCalendar(page, { hold: false }); // the choice is remembered
        for (const [way, month] of [["next", "February 2027"], ["previous", "January 2027"]]) {
          await page.evaluate(() => (window.effects = []));
          await button(page, ARROW[way]).click();
          await showsMonth(page, month);
          await expectEnded(page);
          const [{ timing }] = await page.evaluate(() => window.effects.map(({ timing }) => ({ timing })));
          expect(timing.duration).toBe(EFFECTS[effect].ms);
        }
      }
    });

    test("No effect just changes the month", async ({ page }) => {
      await openCalendar(page, { effect: "none" });
      await button(page, "›").click();
      await showsMonth(page, "February 2027");
      await button(page, "‹").click();
      await button(page, "‹").click();
      await showsMonth(page, "December 2026");
      expect(await started(page)).toBe(0);
      await expectEnded(page);
    });

    test("the default is the card stack, and a wrong saved value too", async ({ page }) => {
      for (const effect of [undefined, "fireworks"]) {
        await openCalendar(page, { effect });
        await button(page, "›").click();
        const [first] = await page.evaluate(() => window.effects.map(({ frames }) => frames));
        expect(first.at(-1).transform).toBe(EFFECTS.card.away[1]);
      }
    });

    test("the height changes smoothly between five and six weeks", async ({ page }) => {
      await openCalendar(page);
      const height = () => page.locator(".month-sheets").evaluate((e) => e.getBoundingClientRect().height);
      const six = await height();
      await button(page, "›").click(); // January has six weeks, February five
      const seen = [];
      for (const part of [0, 0.2, 0.4, 0.6, 0.8]) {
        await page.evaluate((p) => window.moveTo(p), part);
        seen.push(await height());
      }
      await page.evaluate(() => window.finishAll());
      await expectEnded(page);
      const five = await height();
      expect(five).toBeLessThan(six - 40);
      expect(seen[0]).toBeCloseTo(six, 0);
      for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeLessThan(seen[i - 1]);
      expect(seen.at(-1)).toBeGreaterThanOrEqual(five - 0.5);
    });

    test("during the effect a tap on a date does nothing, and a swipe works", async ({ page }) => {
      await openCalendar(page);
      const box = await page.locator(".month-dates").boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + 80;
      const swipe = (from, to, at = y) => drag(page, [[x + from, at], [x + to, at]]);
      await swipe(40, -40);
      await showsMonth(page, "February 2027");
      await expect(copy(page)).toHaveCount(1);
      const chosen = page.locator(".calendar-day").getByText("Thursday, 11 February 2027");
      await expect(chosen).toBeVisible();
      for (const part of [0, 0.5, 0.95]) {
        await page.evaluate((p) => window.moveTo(p), part);
        for (const [dx, dy] of [[0, 0], [-90, 60], [90, 110]]) {
          await page.touchscreen.tap(x + dx, y + dy);
          await page.mouse.click(x + dx, y + dy);
        }
      }
      await expect(chosen).toBeVisible();
      await expect(copy(page)).toHaveCount(1);
      // On the dates, and on the days of the week.
      await swipe(40, -40);
      await showsMonth(page, "March 2027");
      await expect(copy(page)).toHaveCount(1);
      await swipe(-40, 40, box.y - 12);
      await showsMonth(page, "February 2027");
      await expect(copy(page)).toHaveCount(1);
      await page.evaluate(() => window.finishAll());
      await expectEnded(page);
      await dateBox(page, 10).click(); // and now a tap works again
      await expect(page.getByText("Appa's birthday!")).toBeVisible();
    });

    test("another arrow ends the effect first, and starts its own", async ({ page }) => {
      await openCalendar(page);
      for (const [way, month] of [["next", "February 2027"], ["next", "March 2027"], ["previous", "February 2027"]]) {
        await page.evaluate(() => window.moveTo(0.5));
        await button(page, ARROW[way]).click();
        await showsMonth(page, month);
        await expect(copy(page)).toHaveCount(1);
        const now = await page.evaluate(() => ({
          running: document.querySelector(".month-sheets").getAnimations({ subtree: true }).length,
          tops: document.querySelectorAll(".month-top").length,
          copyIsTop: document.querySelector(".month-copy").classList.contains("month-top"),
        }));
        expect(now).toEqual({ running: 3, tops: 1, copyIsTop: way === "next" });
      }
      await page.evaluate(() => window.finishAll());
      await expectEnded(page);
      // Very quickly, one straight after the other.
      await page.evaluate(async () => {
        window.hold = false;
        const next = document.querySelector('[title="Next month"]');
        for (let i = 0; i < 10; i++) {
          next.click();
          await new Promise((resolve) => setTimeout(resolve));
        }
      });
      await showsMonth(page, "December 2027");
      await expectEnded(page);
    });

    test("Today, a new day and Coming up have no effect, and end one", async ({ page, isMobile }) => {
      await openCalendar(page);
      const during = async (action, month) => {
        await button(page, "›").click();
        await expect(copy(page)).toHaveCount(1);
        const count = await started(page);
        await action();
        await showsMonth(page, month);
        await expectEnded(page);
        expect(await started(page)).toBe(count);
      };
      await during(() => button(page, "↩ Today").click(), "January 2027");
      if (!isMobile) {
        await during(() => page.locator(".coming-up button", { hasText: "Akka" }).click(), "June 2027");
        await button(page, "↩ Today").click();
      }
      await during(async () => {
        await page.clock.setFixedTime("2027-01-12T07:00:00+05:30");
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      }, "February 2027");
      const count = await started(page);
      await button(page, "↩ Today").click(); // and with nothing running
      await showsMonth(page, "January 2027");
      expect(await started(page)).toBe(count);
    });

    test("leaving the page ends the effect, and a date from the list has none", async ({ page }) => {
      await openCalendar(page);
      await button(page, "›").click();
      await expect(copy(page)).toHaveCount(1);
      await menuLink(page, "Reminders").click();
      await expect(page.getByRole("heading", { name: "Reminders", exact: true })).toBeVisible();
      await expect(copy(page)).toHaveCount(0);
      const running = await page.evaluate(() => window.effects.filter((e) => e.animation.playState !== "idle").length);
      expect(running).toBe(0);
      const count = await started(page);
      await page.getByRole("link", { name: /Akka/ }).click();
      await showsMonth(page, "June 2027");
      expect(await started(page)).toBe(count);
      await expectEnded(page);
    });

    test("no effect with less motion, or in a browser that can't", async ({ page }) => {
      await openCalendar(page);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await button(page, "›").click();
      await showsMonth(page, "February 2027");
      expect(await started(page)).toBe(0);
      await expectEnded(page);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.evaluate(() => delete Element.prototype.animate);
      await page.evaluate(() => (Element.prototype.animate = undefined));
      await button(page, "›").click();
      await showsMonth(page, "March 2027");
      await expectEnded(page);
    });

    test("where inert isn't supported, the Tab key still skips the copy", async ({ page }) => {
      await openCalendar(page);
      await button(page, "›").click();
      await copy(page).evaluate((e) => e.removeAttribute("inert"));
      await button(page, "‹").focus();
      for (let i = 0; i < 45; i++) {
        await page.keyboard.press("Tab");
        expect(await page.evaluate(() => Boolean(document.activeElement.closest(".month-copy")))).toBe(false);
      }
    });
  });
}
