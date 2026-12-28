// Light and dark: the choice in Settings, how it is remembered, and what shows before
// the app has loaded.
import { button, expect, menuLink, test } from "./helpers.js";

const KEY = "ninaivootal-appearance";
const CHOICES = ["Automatic", "Light", "Dark"];
const LOOK = {
  light: { page: "rgb(255, 255, 255)", bar: "#2C6BA6" },
  dark: { page: "rgb(16, 23, 31)", bar: "#10171F" },
};

async function expectMode(page, mode) {
  await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
  await expect(page.locator("html")).toHaveCSS("color-scheme", mode);
  await expect(page.locator("body")).toHaveCSS("background-color", LOOK[mode].page);
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(1);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", LOOK[mode].bar);
}
async function expectChosen(page, chosen) {
  const group = page.getByRole("group", { name: "Appearance" });
  await expect(group.getByRole("button")).toHaveText(CHOICES);
  for (const name of CHOICES) {
    await expect(group.getByRole("button", { name })).toHaveAttribute("aria-pressed", String(name === chosen));
  }
}
const device = (page, colorScheme) => page.emulateMedia({ colorScheme });
const saved = (page) => page.evaluate((key) => localStorage.getItem(key), KEY);

test("Automatic is the default, and follows the device at once", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.goto("/settings");
  await expectChosen(page, "Automatic");
  await expect(page.getByText("Automatic follows your phone or laptop. This choice is only for this device.")).toBeVisible();
  expect(await saved(page)).toBeNull();
  for (const mode of ["light", "dark", "light"]) {
    await device(page, mode);
    await expectMode(page, mode);
  }
});

test("Light and Dark stay, whatever the device does, also after a reload", async ({ page, person }) => {
  const before = await person.profile();
  await page.goto("/settings");
  for (const [name, mode, other] of [["Dark", "dark", "light"], ["Light", "light", "dark"]]) {
    await device(page, other);
    await button(page, name).click();
    await expectChosen(page, name);
    await expectMode(page, mode);
    await device(page, mode);
    await device(page, other);
    await expectMode(page, mode);
    await page.reload();
    await expectMode(page, mode);
    await expectChosen(page, name);
  }
  await button(page, "Automatic").click();
  await expectMode(page, "dark"); // the device, still
  await page.reload();
  await expectChosen(page, "Automatic");
  await expectMode(page, "dark");
  // Nothing about it is sent to the database.
  expect(Object.keys(await person.profile()).sort()).toEqual(Object.keys(before).sort());
});

test("the page is dark before the app's code has loaded", async ({ page }) => {
  await page.goto("/");
  await page.evaluate((key) => localStorage.setItem(key, "dark"), KEY);
  await page.route(/\/assets\/.*\.js$/, () => {}); // never answered
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator("#root")).toBeAttached();
  await expectMode(page, "dark");
  await expect(page.locator("#root")).toBeEmpty();
  // What is really painted.
  const shot = (await page.screenshot({ clip: { x: 0, y: 0, width: 1, height: 1 } })).toString("base64");
  const painted = await page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const pen = document.createElement("canvas").getContext("2d");
    pen.drawImage(image, 0, 0);
    return [...pen.getImageData(0, 0, 1, 1).data];
  }, shot);
  expect(painted).toEqual([16, 23, 31, 255]);
});

test("the mode is set before the fonts and the styles are asked for", async ({ page }) => {
  const html = await (await page.request.get("/")).text();
  const script = html.indexOf("window.showAppearance(choice)");
  expect(script).toBeGreaterThan(0);
  expect(script).toBeLessThan(html.indexOf("fonts.googleapis.com"));
  expect(script).toBeLessThan(html.indexOf('rel="stylesheet"'));
});

test("a wrong stored value counts as Automatic", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  for (const wrong of ["purple", "", "DARK", "null", '{"a":1}']) {
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, wrong]);
    await page.goto("/settings");
    await expectChosen(page, "Automatic");
    for (const mode of ["dark", "light"]) {
      await device(page, mode);
      await expectMode(page, mode);
    }
  }
});

for (const [how, block] of [
  ["blocked", () => Object.defineProperty(window, "localStorage", { get() { throw new DOMException("no", "SecurityError"); } })],
  ["missing", () => Object.defineProperty(window, "localStorage", { value: null })],
  ["full", () => (Storage.prototype.setItem = () => { throw new DOMException("no", "QuotaExceededError"); })],
]) {
  test(`with storage ${how}, the app works and a choice lasts until a reload`, async ({ page, person }) => {
    expect(person.uid).toBeTruthy();
    await page.addInitScript(block);
    await page.goto("/settings");
    await expectChosen(page, "Automatic");
    await expectMode(page, "light");
    await button(page, "Dark").click();
    await expectChosen(page, "Dark");
    await expectMode(page, "dark");
    await page.getByLabel("When the month changes").selectOption("Book page");
    await expect(page.getByLabel("When the month changes")).toHaveValue("book");
    await menuLink(page, "Calendar").click();
    await expect(page.getByText("January 2027", { exact: true })).toBeVisible();
    await expectMode(page, "dark");
    await page.goto("/settings");
    await expectChosen(page, "Automatic");
    await expectMode(page, "light");
  });
}

test("other open tabs change too, also one on another page", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.goto("/settings");
  const other = await page.context().newPage();
  await other.goto("/settings");
  const third = await page.context().newPage();
  await third.goto("/privacy");
  for (const [name, mode] of [["Dark", "dark"], ["Light", "light"], ["Dark", "dark"], ["Automatic", "light"]]) {
    await button(page, name).click();
    await expectMode(other, mode);
    await expectChosen(other, name);
    await expectMode(third, mode);
  }
  await page.getByLabel("When the month changes").selectOption("Wall calendar");
  await expect(other.getByLabel("When the month changes")).toHaveValue("wall");
  // Somebody clears everything the browser has saved for the app.
  await button(page, "Dark").click();
  await expectMode(other, "dark");
  await page.evaluate(() => localStorage.clear());
  await expectMode(other, "light");
  await expectChosen(other, "Automatic");
});

test("signing out keeps the choice", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.goto("/settings");
  await button(page, "Dark").click();
  await button(page, "Sign out").click();
  await expect(button(page, "Sign in with Google")).toBeVisible();
  await expectMode(page, "dark");
  await page.reload();
  await expect(button(page, "Sign in with Google")).toBeVisible();
  await expectMode(page, "dark");
});

test("the choices are at the top of Settings, and work with the keyboard", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.goto("/settings");
  const group = page.getByRole("group", { name: "Appearance" });
  await expect(group).toHaveAccessibleDescription(/^Automatic follows your phone/);
  const emails = page.getByRole("switch", { name: "Email reminders" });
  await expect(emails).toBeVisible();
  const top = async (locator) => (await locator.boundingBox()).y;
  expect(await top(group)).toBeLessThan(await top(emails));
  for (const name of CHOICES) {
    expect((await button(page, name).boundingBox()).height).toBeGreaterThanOrEqual(44);
  }
  await button(page, "Automatic").focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(button(page, "Dark")).toBeFocused();
  await page.keyboard.press("Space");
  await expectMode(page, "dark");
  await expect(button(page, "Dark")).toHaveCSS("outline-color", "rgb(140, 192, 238)");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await expectMode(page, "light");
  await expectChosen(page, "Light");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("When the month changes")).toBeFocused();
});

test("the month effect is remembered, and Card stack is the default", async ({ page, person }) => {
  const before = await person.profile();
  await page.goto("/settings");
  const box = page.getByLabel("When the month changes");
  await expect(box).toHaveValue("card");
  await expect(box.getByRole("option")).toHaveText(["Card stack", "Book page", "Wall calendar", "Tear-off sheet", "No effect"]);
  for (const value of ["book", "wall", "tear", "none", "card"]) {
    await box.selectOption(value);
    await page.reload();
    await expect(box).toHaveValue(value);
  }
  await page.evaluate(() => localStorage.setItem("ninaivootal-month-effect", "fireworks"));
  await page.reload();
  await expect(box).toHaveValue("card");
  expect(Object.keys(await person.profile()).sort()).toEqual(Object.keys(before).sort());
});

test("Settings says when the device asks for less motion", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.goto("/settings");
  const note = page.getByText("Your device is set to reduce motion, so no effect is shown.");
  await expect(note).toBeVisible();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(note).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(note).toBeVisible();
});

test("the choices are there even when the rest of Settings can't load", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.route(/127\.0\.0\.1:8080/, (route) => route.abort());
  await page.goto("/settings");
  await expect(page.getByText(/^Could not load your settings/)).toBeVisible();
  await button(page, "Dark").click();
  await expectMode(page, "dark");
});
