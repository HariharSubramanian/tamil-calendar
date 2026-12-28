// For the tests of what moves when the month changes: how each effect should move, and
// a calendar where every effect can be held still, to look at one moment.
import { expect } from "./helpers.js";

const card = "cubic-bezier(.35,.15,.2,1)";
const tear = "cubic-bezier(.4,0,.6,1)";
// How the old month leaves, exactly as it was asked for.
export const EFFECTS = {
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
export const ARROW = { next: "›", previous: "‹" };

export const showsMonth = (page, name) => expect(page.locator(".month-title")).toHaveText(name);
export const copy = (page) => page.locator(".month-copy");
export const started = (page) => page.evaluate(() => window.effects.length);

// Writes down every effect. With `hold`, each one stops at its start.
export async function openCalendar(page, { effect, hold = true, path = "/calendar" } = {}) {
  await page.addInitScript(([effect, hold]) => {
    if (effect) localStorage.setItem("ninaivootal-month-effect", effect);
    window.effects = [];
    window.hold = hold;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, timing) {
      const animation = animate.call(this, frames, timing);
      const isCopy = this.classList.contains("month-copy");
      const what = this.classList.contains("day")
        ? "ring"
        : this.classList.contains("month-sheets") ? "sheets" : isCopy ? "copy" : "dates";
      window.effects.push({ what, frames, timing, animation });
      if (window.hold) animation.pause();
      return animation;
    };
    // Every held effect, at one moment between 0 and 1.
    window.moveTo = (part) => {
      for (const a of document.getAnimations()) a.currentTime = part * a.effect.getTiming().duration;
    };
    // The same for several pages: this many milliseconds after they all began.
    window.moveToTime = (ms) => {
      for (const a of document.getAnimations()) a.currentTime = ms;
    };
    window.finishAll = () => document.getAnimations().forEach((a) => a.finish());
  }, [effect, hold]);
  await page.goto(path);
  await expect(page.locator(".month-title")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

// Nothing is left of an effect.
export async function expectEnded(page) {
  await expect(copy(page)).toHaveCount(0);
  await expect(page.locator(".day-ringing")).toHaveCount(0);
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
        rings: document.querySelectorAll(".day-ringing").length,
      };
    }),
  ).toEqual({
    children: 1,
    classes: ["month-sheets", "month-dates"],
    style: "",
    overflow: "visible",
    transform: "none",
    running: 0,
    rings: 0,
  });
}

