// The look: every page at five screen sizes, the menu, the keyboard, and long or
// many reminders.
import {
  addLink,
  birthday,
  button,
  card,
  deleteButton,
  editButton,
  expect,
  expectToFit,
  menuLink,
  openList,
  star,
  test,
} from "./helpers.js";

const LONG = "Venkatasubramaniaswamy Balasubrahmanyan Thiruvenkatanathan's grandson";
const ONE_WORD = "Aaaaaaaaaabbbbbbbbbbccccccccccddddddddddeeeeeeeeeeffffffffff";
const TAMIL =
  "கோயம்புத்தூர் பெரியம்மாவின் மூத்த மகள் காமாட்சியின் அறுபதாம் பிறந்தநாள் விழா";
const MENU = ["Calendar", "Reminders", "Settings"];

const SIZES = [
  { width: 320, height: 640, laptop: false },
  { width: 390, height: 844, laptop: false },
  { width: 768, height: 1024, laptop: false },
  { width: 1024, height: 768, laptop: true },
  { width: 1440, height: 900, laptop: true },
];
const setSize = (page, { width, height }) => page.setViewportSize({ width, height });
const menuBar = (page) => page.getByRole("banner");
const day = (page, name) => page.getByRole("button", { name });

const busyDay = [
  birthday(LONG, 15, 1, { year: 1965, emailMe: false }),
  birthday(TAMIL, 15, 1, { alertMessage: TAMIL }),
  birthday(ONE_WORD, 15, 1, { alertMessage: ONE_WORD }),
  birthday("Amma", 15, 1),
  birthday("Appa", 15, 1),
  star("Paati", "Thai", "Swathi"),
  birthday("New year", 5, 1),
];

// Measures what is on screen. Runs in the browser.
function findProblems() {
  const problems = [];
  const shown = (e) => e.checkVisibility({ visibilityProperty: true });
  const name = (e) =>
    `<${e.tagName.toLowerCase()}> ${(e.getAttribute("aria-label") || e.textContent || e.placeholder || "").slice(0, 40)}`;

  // Any CSS colour as [red, green, blue, opacity].
  const pen = Object.assign(document.createElement("canvas"), { width: 1, height: 1 })
    .getContext("2d", { willReadFrequently: true });
  const read = (colour) => {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = colour;
    pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = ([r, g, b, a], back) =>
    [r, g, b].map((c, i) => c * a + back[i] * (1 - a));
  const behind = (e) => {
    if (!e) return [255, 255, 255];
    const style = getComputedStyle(e);
    // The sign-in page fades from light blue; that end is the harder one to read on.
    const fade = style.backgroundImage.match(/rgb\([^)]*\)/);
    const colour = read(fade ? fade[0] : style.backgroundColor);
    return colour[3] === 1 ? colour.slice(0, 3) : over(colour, behind(e.parentElement));
  };
  const light = (rgb) => {
    const [r, g, b] = rgb.map((c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (colour, back) => {
    const [a, b] = [light(over(read(colour), back)), light(back)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };

  for (const e of document.querySelectorAll("body *")) {
    if (!shown(e) || e.closest("svg")) continue;
    const box = e.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (box.left < -0.5 || box.right > innerWidth + 0.5) problems.push(`off screen: ${name(e)}`);

    // Only a name on a laptop's date may be shortened; it is whole beside the month.
    const style = getComputedStyle(e);
    if (
      style.display !== "inline" &&
      !e.classList.contains("day-name") &&
      !["INPUT", "SELECT"].includes(e.tagName) &&
      (e.scrollWidth > e.clientWidth + 1 || (style.overflowY !== "visible" && e.scrollHeight > e.clientHeight + 1))
    ) problems.push(`cut off: ${name(e)}`);

    if (e.matches("a, button, input, select") && box.height < 43.99) {
      problems.push(`only ${box.height}px high: ${name(e)}`);
    }
    const back = behind(e);
    const hasText = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    if ((hasText || e.matches("input, select")) && !e.closest(":disabled")) {
      const ratio = contrast(style.color, back);
      if (ratio < 4.5) problems.push(`text contrast ${ratio.toFixed(2)}: ${name(e)}`);
    }
    if (e.matches("input, select")) {
      const edge = contrast(style.borderTopColor, behind(e.parentElement));
      if (edge < 3) problems.push(`border contrast ${edge.toFixed(2)}: ${name(e)}`);
      const hint = contrast(getComputedStyle(e, "::placeholder").color, back);
      if (e.placeholder && hint < 4.5) problems.push(`hint contrast ${hint.toFixed(2)}: ${name(e)}`);
      if (!e.labels.length) problems.push(`no label: ${name(e)}`);
    }
  }
  return problems;
}

async function expectGoodPage(page) {
  await expectToFit(page);
  expect(await page.evaluate(findProblems)).toEqual([]);
}

// Scrolled to the end, the last thing on the page is above the phone's menu.
async function expectNothingBehindMenu(page) {
  const { menuTop, lastBottom } = await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    const bottoms = [...document.querySelectorAll("main *")]
      .filter((e) => e.checkVisibility())
      .map((e) => e.getBoundingClientRect().bottom);
    return {
      menuTop: document.querySelector("header").getBoundingClientRect().top,
      lastBottom: Math.max(...bottoms),
    };
  });
  expect(lastBottom).toBeLessThanOrEqual(menuTop);
}

for (const size of SIZES) {
  const { width, height, laptop } = size;

  test(`at ${width}px, every page fits and is easy to read and tap`, async ({ page, person }) => {
    await setSize(page, size);
    await person.has(...busyDay);

    await page.goto("/calendar");
    await day(page, /^Friday,? 15 January 2027, 5 reminders$/).click();
    await expect(page.getByText("January 15, 2027")).toBeVisible();
    await expectGoodPage(page);
    if (!laptop) await expectNothingBehindMenu(page);

    await openList(page);
    await button(page, `Delete ${LONG}`).click();
    await expect(page.getByText(/can’t be undone/)).toBeVisible();
    await expectGoodPage(page);
    if (!laptop) await expectNothingBehindMenu(page);

    await editButton(page, TAMIL).click();
    await expect(button(page, "Update Reminder")).toBeVisible();
    await expectGoodPage(page);
    await page.goto("/reminders/add");
    await button(page, "Tamil (Star) Birthday").click();
    await expectGoodPage(page);

    await page.goto("/settings");
    await expect(page.getByText(LONG, { exact: true })).toBeVisible();
    await expectGoodPage(page);
    if (!laptop) await expectNothingBehindMenu(page);

    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectGoodPage(page);
    if (!laptop) await expectNothingBehindMenu(page);
  });

  test(`at ${width}px, the sign-in page fits and is easy to read and tap`, async ({ page }) => {
    await setSize(page, size);
    await page.goto("/");
    await expect(button(page, "Sign in with Google")).toBeVisible();
    await expectGoodPage(page);
  });

  test(`at ${width}px, the right menu is shown and reaches every page`, async ({ page, person }) => {
    expect(person.uid).toBeTruthy();
    await setSize(page, size);
    await page.goto("/calendar");

    const box = await menuBar(page).boundingBox();
    expect(box.width).toBe(width);
    if (laptop) expect(box.y).toBe(0);
    else expect(Math.round(box.y + box.height)).toBe(height);
    await expect(menuBar(page).getByText("Ninaivootal")).toBeVisible({ visible: laptop });
    await expect(menuBar(page).locator("a", { hasText: "+ Add" })).toBeVisible({ visible: laptop });

    for (const [name, url] of [
      ["Reminders", "/reminders/list"],
      ["Settings", "/settings"],
      ["Calendar", "/calendar"],
    ]) {
      await menuLink(page, name).click();
      await expect(page).toHaveURL(url);
      for (const other of MENU) {
        if (other === name) await expect(menuLink(page, other)).toHaveAttribute("aria-current", "page");
        else await expect(menuLink(page, other)).not.toHaveAttribute("aria-current");
      }
    }
    await menuLink(page, "Settings").click();
    await page.getByRole("link", { name: "Your privacy" }).click();
    await expect(page).toHaveURL("/privacy");

    // The form is the one page without the menu, and only on phones.
    await menuLink(page, "Reminders").click();
    await addLink(page).click();
    await expect(page).toHaveURL("/reminders/add");
    await expect(menuBar(page)).toBeVisible({ visible: laptop });
    await button(page, "✕ Close").click();
    await expect(menuBar(page)).toBeVisible();
  });

  test(`at ${width}px, the pages are as wide as they should be`, async ({ page, person }) => {
    await setSize(page, size);
    await person.has(birthday("Amma", 15, 1), birthday("Appa", 16, 1));
    const pageWidth = async () => (await page.getByRole("main").boundingBox()).width;

    await page.goto("/reminders/list");
    const amma = await card(page, "Amma").boundingBox();
    const appa = await card(page, "Appa").boundingBox();
    expect(await pageWidth()).toBe(Math.min(width, laptop ? 1180 : 640));
    if (laptop) {
      expect(appa.y).toBe(amma.y);
      expect(appa.x).toBeGreaterThan(amma.x + amma.width);
    } else {
      expect(appa.x).toBe(amma.x);
      expect(appa.y).toBeGreaterThanOrEqual(amma.y + amma.height);
    }
    for (const path of ["/reminders/add", "/settings", "/privacy"]) {
      await page.goto(path);
      const box = await page.getByRole("main").boundingBox();
      expect(box.width).toBe(Math.min(width, 640));
      expect(box.x).toBeCloseTo((width - box.width) / 2, 0);
    }
  });
}

test("the layout changes at exactly 900px", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.goto("/calendar");
  await expect(page.getByText("January 2027", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 899, height: 800 });
  await expect(menuBar(page).getByText("Ninaivootal")).toBeHidden();
  await page.setViewportSize({ width: 900, height: 800 });
  await expect(menuBar(page).getByText("Ninaivootal")).toBeVisible();
  await expectGoodPage(page);
});

test("a laptop shows two names on a date, and the next three reminders", async ({ page, person }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await person.has(...busyDay, birthday("Two A", 20, 1), birthday("Two B", 20, 1));
  await page.goto("/calendar");
  const busy = day(page, /15 January 2027/);
  await expect(busy.locator(".day-name:visible")).toHaveCount(2);
  await expect(busy.getByText("+3 more")).toBeVisible();
  const two = day(page, /20 January 2027/);
  await expect(two.locator(".day-name:visible")).toHaveCount(2);
  await expect(two.getByText(/more/)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Coming up" })).toBeVisible();
  await expect(page.locator(".coming-up li:visible")).toHaveCount(3);

  // Both are beside the month, the chosen day first.
  await busy.click();
  const month = await page.locator(".calendar-month").boundingBox();
  const chosen = await page.getByText("January 15, 2027").boundingBox();
  const next = await page.getByRole("heading", { name: "Coming up" }).boundingBox();
  expect(chosen.x).toBeGreaterThan(month.x + month.width);
  expect(next.x).toBeGreaterThan(month.x + month.width);
  expect(next.y).toBeGreaterThan(chosen.y);
  // The names that didn't fit on the date are all here.
  for (const label of [LONG, TAMIL, ONE_WORD, "Amma", "Appa"]) {
    await expect(page.locator(".calendar-day").getByText(label, { exact: true }).first()).toBeVisible();
  }
});

test("a phone shows dots, and only the next reminder", async ({ page, person }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await person.has(...busyDay);
  await page.goto("/calendar");
  await expect(day(page, /15 January 2027/).locator(".day-dots")).toBeVisible();
  await expect(page.locator(".day-name:visible")).toHaveCount(0);
  await expect(page.locator(".coming-up li:visible")).toHaveCount(1);
});

const boxOf = (locator) => locator.boundingBox();
const right = (box) => box.x + box.width;
const middle = (box) => box.y + box.height / 2;

for (const { width, height, laptop } of SIZES) {
  test(`at ${width}px, Edit and Delete are on the right of the card, beside the text`, async ({ page, person }) => {
    await page.setViewportSize({ width, height });
    await person.has(...busyDay);
    await openList(page);
    for (const label of ["Amma", LONG, TAMIL, ONE_WORD]) {
      const edge = await boxOf(card(page, label));
      const text = await boxOf(card(page, label).getByRole("link"));
      const name = await boxOf(card(page, label).getByText(label, { exact: true }));
      const edit = await boxOf(editButton(page, label)); // found by its full name
      const remove = await boxOf(deleteButton(page, label));
      expect(right(name)).toBeLessThanOrEqual(edit.x);
      expect(right(text)).toBeLessThanOrEqual(edit.x);
      expect(right(edit)).toBeLessThanOrEqual(remove.x);
      expect(right(remove)).toBeLessThan(right(edge));
      expect(right(edge) - right(remove)).toBeLessThan(20);
      for (const one of [edit, remove]) {
        expect(Math.min(one.width, one.height)).toBeGreaterThanOrEqual(44);
        expect(Math.abs(middle(one) - middle(text))).toBeLessThan(2);
      }
      for (const [find, word] of [[editButton, "Edit"], [deleteButton, "Delete"]]) {
        const shown = find(page, label);
        await expect(shown.locator("svg")).toBeVisible();
        await expect(shown.getByText(word, { exact: true })).toBeVisible({ visible: laptop });
      }
    }
    // Shorter than with the buttons under the text, which was 148px.
    expect((await boxOf(card(page, "Amma"))).height).toBeLessThan(110);
  });

  test(`at ${width}px, the calendar's title, Today and + Add are in the right places`, async ({ page, person }) => {
    expect(person.uid).toBeTruthy();
    await page.setViewportSize({ width, height });
    await page.goto("/calendar");
    const title = page.getByRole("heading", { name: "Calendar", exact: true });
    const month = page.getByRole("heading", { name: /^[A-Z][a-z]+ 20\d\d$/ });
    await expect(month).toBeVisible();
    await expect(title).toBeVisible({ visible: !laptop });
    await expect(button(page, "↩ Today")).toHaveCount(0);
    await button(page, "›").click();

    const add = await boxOf(addLink(page));
    const today = await boxOf(button(page, "↩ Today")); // exactly one is shown
    if (laptop) {
      const name = await boxOf(month);
      expect(today.x).toBeGreaterThan(right(name));
      expect(Math.abs(middle(today) - middle(name))).toBeLessThan(3);
      return;
    }
    const main = await boxOf(page.getByRole("main"));
    const heading = await boxOf(title);
    expect(heading.x).toBe(main.x + 16);
    expect(right(add)).toBeCloseTo(right(main) - 16, 0);
    expect(right(heading)).toBeLessThan(today.x);
    expect(right(today)).toBeLessThan(add.x);
    expect(add.x - right(today)).toBeLessThan(12);
    for (const box of [heading, today]) expect(Math.abs(middle(box) - middle(add))).toBeLessThan(2);
    // The same place as on the Reminders page.
    await menuLink(page, "Reminders").click();
    await expect(page.getByRole("heading", { name: "Reminders", exact: true })).toBeVisible();
    const other = await boxOf(addLink(page));
    expect([other.x, other.y]).toEqual([add.x, add.y]);
  });

  test(`at ${width}px, no month name touches a button`, async ({ page, person }) => {
    expect(person.uid).toBeTruthy();
    await page.setViewportSize({ width, height });
    await page.goto("/calendar");
    const seen = [];
    for (let i = 0; i < 12; i++) {
      const month = page.getByRole("heading", { name: /^[A-Z][a-z]+ 2027$/ });
      seen.push(await month.textContent());
      const touching = await month.evaluate((heading) => {
        const text = document.createRange(); // the words, not the empty space around
        text.selectNodeContents(heading);
        const a = text.getBoundingClientRect();
        return [...document.querySelectorAll("button, a")]
          .filter((e) => e.checkVisibility())
          .filter((e) => {
            const b = e.getBoundingClientRect();
            return a.left < b.right + 4 && b.left < a.right + 4 && a.top < b.bottom && b.top < a.bottom;
          })
          .map((e) => e.textContent);
      });
      expect(touching, seen.at(-1)).toEqual([]);
      if (i < 11) await button(page, "›").click();
    }
    expect(seen).toContain("September 2027");
    expect(new Set(seen).size).toBe(12);
  });
}

test("everything can be done with the keyboard", async ({ page, person }) => {
  await person.has(birthday("Amma", 29, 1), birthday("Appa", 2, 6));
  await page.goto("/calendar");
  const amma = day(page, /^Friday,? 29 January 2027, 1 reminder$/);
  await expect(day(page, /^Monday,? 11 January 2027$/)).toHaveAttribute("aria-current", "date");

  // Tab goes to the menu, then on to the dates.
  const visited = [];
  for (let i = 0; i < 60 && !(await amma.evaluate((e) => e === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
    visited.push(await page.evaluate(() => document.activeElement.textContent));
  }
  await expect(amma).toBeFocused();
  for (const name of [...MENU, "+ Add", "‹", "›"]) expect(visited).toContain(name);
  // The date is never left behind the phone's menu.
  const { menuTop, dateBottom, menuFixed } = await amma.evaluate((e) => ({
    menuTop: document.querySelector("header").getBoundingClientRect().top,
    dateBottom: e.getBoundingClientRect().bottom,
    menuFixed: getComputedStyle(document.querySelector("header")).position === "fixed",
  }));
  if (menuFixed) expect(dateBottom).toBeLessThanOrEqual(menuTop);
  expect(await amma.evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe("none");

  await page.keyboard.press("Enter");
  await expect(amma).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Amma's birthday!")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(amma).toHaveAttribute("aria-pressed", "false");

  await menuLink(page, "Reminders").focus();
  await page.keyboard.press("Enter");
  await expect(card(page, "Appa")).toBeVisible();
  await card(page, "Appa").getByRole("link").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("June 2, 2027")).toBeVisible();
});

test("+ Add while editing on a laptop opens an empty form", async ({ page, person }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await person.has(birthday("Amma", 15, 1));
  await openList(page);
  await editButton(page, "Amma").click();
  await expect(page.getByLabel("Name / Label")).toHaveValue("Amma");
  await addLink(page).click();
  await expect(page.getByRole("heading", { name: "Add a Reminder" })).toBeVisible();
  await expect(page.getByLabel("Name / Label")).toHaveValue("");
  await expect(page.getByLabel("Day (required)")).toHaveValue("");
});

test("the loading screen is shown while the app finds out who is signed in", async ({ page, person }) => {
  let goOn;
  await page.route(/accounts:lookup/, async (route) => {
    await new Promise((resolve) => (goOn = resolve));
    await route.continue();
  });
  await page.reload();
  await expect(page.getByText("Loading…", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Tamil Calendar" })).toBeVisible();
  await expect.poll(() => Boolean(goOn)).toBe(true);
  goOn();
  await expect(page.getByText(person.email)).toBeVisible();
});
