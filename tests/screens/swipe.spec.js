// Swiping on the month, with real touches sent through Chromium itself.
import { birthday, button, dateBox, expect, test } from "./helpers.js";

const SIZES = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 900, height: 700 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1280, height: 672 },
  { width: 1366, height: 625 },
  { width: 1440, height: 780 },
  { width: 1536, height: 730 },
];
test.use({ hasTouch: true });

const showsMonth = (page, name) =>
  expect(page.locator(".month-title")).toHaveText(name);
const zoom = (page) => page.evaluate(() => window.visualViewport.scale);

// `fingers`: for each finger, where it goes: [[x, y], [x, y]].
async function drag(page, ...fingers) {
  const cdp = await page.context().newCDPSession(page);
  const at = (part) =>
    fingers.map(([[x1, y1], [x2, y2]], id) => ({
      id,
      x: x1 + (x2 - x1) * part,
      y: y1 + (y2 - y1) * part,
    }));
  const send = (type, touchPoints) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", at(0));
  for (let i = 1; i <= 8; i++) await send("touchMove", at(i / 8));
  await send("touchEnd", []);
  await cdp.detach();
}

// Nothing may happen, so give it time to go wrong.
async function expectStill(page, month, action) {
  await action();
  await page.waitForTimeout(250);
  await showsMonth(page, month);
}

async function openAt(page, size) {
  await page.setViewportSize(size);
  await page.goto("/calendar");
  await showsMonth(page, "January 2027");
  const box = await page.locator(".month-grid").boundingBox();
  return { x: box.x + box.width / 2, y: box.y + 100, box };
}

for (const size of SIZES) {
  test(`at ${size.width}x${size.height}, a swipe on the month changes it`, async ({ page, person }) => {
    expect(person.uid).toBeTruthy();
    const { x, y, box } = await openAt(page, size);
    await drag(page, [[x + 40, y], [x - 40, y]]);
    await showsMonth(page, "February 2027");
    await drag(page, [[x - 40, y], [x + 40, y + 20]]);
    await showsMonth(page, "January 2027");
    await drag(page, [[x - 40, y], [x + 40, y]]);
    await showsMonth(page, "December 2026");
    await button(page, "›").click(); // the arrows are still there
    await showsMonth(page, "January 2027");

    const still = (...fingers) => expectStill(page, "January 2027", () => drag(page, ...fingers));
    await still([[x + 22, y], [x - 23, y]]); // 45px
    await still([[x + 40, y], [x - 40, y + 45]]); // too slanted
    await still([[x, y], [x, y + 90]]); // straight down
    await still([[x + 40, y], [x - 40, y]], [[x + 40, y + 60], [x - 40, y + 60]]); // two fingers
    // Only on the dates: not on the name of the month.
    await still([[x + 40, box.y - 30], [x - 40, box.y - 30]]);
  });
}

test("a swipe from the edge of the screen is left to the phone", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  const { y } = await openAt(page, { width: 390, height: 844 });
  await expectStill(page, "January 2027", () => drag(page, [[20, y], [200, y]]));
  await expectStill(page, "January 2027", () => drag(page, [[370, y], [200, y]]));
  await drag(page, [[26, y], [200, y]]);
  await showsMonth(page, "December 2026");
  await drag(page, [[364, y], [200, y]]);
  await showsMonth(page, "January 2027");
  // The browser's own Back, for a sideways swipe on a laptop's touchpad.
  await expect(page.locator("html")).toHaveCSS("overscroll-behavior-x", "none");
  await expect(page.locator(".month-grid")).toHaveCSS("touch-action", "auto");
});

test("tapping a date and scrolling still work", async ({ page, person }) => {
  await person.has(birthday("Amma", 15, 1));
  const { x, y } = await openAt(page, { width: 390, height: 500 });
  await dateBox(page, 15).tap();
  await expect(page.getByText("Amma's birthday!")).toBeVisible();
  await drag(page, [[x, y + 120], [x, y - 80]]);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
  await showsMonth(page, "January 2027");
});

test.describe("on a phone", () => {
  test.use({ isMobile: true }); // only then does Chromium zoom with two fingers
  test("pinching still zooms, and a zoomed-in page is moved, not swiped", async ({ page, person }) => {
    expect(person.uid).toBeTruthy();
    const { x, y } = await openAt(page, { width: 390, height: 844 });
    await drag(page, [[x - 30, y], [x - 110, y]], [[x + 30, y], [x + 110, y]]);
    await expect.poll(() => zoom(page)).toBeGreaterThan(1.5);
    await showsMonth(page, "January 2027");
    await expectStill(page, "January 2027", () => drag(page, [[x + 80, y], [x - 80, y]]));
  });
});
