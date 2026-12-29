// The page that sends a wish. The links are read, never opened. Today is Monday, 11
// January 2027.
import { deleteDocument } from "../support/emulators.js";
import {
  CONNECTION,
  PHONE,
  birthday,
  button,
  expect,
  expectToFit,
  fillBroken,
  openList,
  star,
  test,
  wish,
  wishRow,
} from "./helpers.js";
import { LONG, manyWishes } from "./everyScreen.js";

const TEXT = "இனிய நாள்!\nAmma & Appa #1 🎂 100% + more";
const byNumber = { phone: PHONE };
const bySms = { by: "sms", phone: PHONE };
const textBox = (page) => page.getByLabel("Your wish");
const open = (page, date = "2027-01-12", id = "r0") =>
  page.goto(`/reminders/wish/${id}?for=${date}`);
const openLink = (page) => page.getByRole("link", { name: /^Open (WhatsApp|Messages)$/ });
const title = (page) => page.getByRole("heading", { level: 2 });
const shows = (page, words) => expect(page.getByText(words, { exact: true })).toBeVisible();
const yes = (page) => button(page, "Yes, I’ve sent it");
const draft = (page) => page.evaluate(() => JSON.stringify(sessionStorage));
const TOMORROW_NOTE = "To wish on the day, come back tomorrow.";
const SMS_NOTE = "To send this by SMS, open Ninaivootal on your phone.";

test("tomorrow, to a number", async ({ page, person }) => {
  await person.has(birthday("Appa", 12, 1, wish(TEXT, byNumber)));
  await open(page);
  await expect(title(page)).toHaveText("Appa’s birthday is tomorrow");
  await shows(page, "Tuesday, 12 January");
  await shows(page, TOMORROW_NOTE);
  await expect(textBox(page)).toHaveValue(TEXT);
  await shows(page, "Changes here are only for this time.");
  await shows(page, "Opens Appa’s chat, the number ending 0123, with your wish typed. You press Send there.");
  await shows(page, "Did you send it?");
  await shows(page, "This only marks it as done. Nothing is sent.");

  const link = openLink(page);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  const url = new URL(await link.getAttribute("href"));
  expect(url.origin + url.pathname).toBe("https://wa.me/447700900123");
  expect([...url.searchParams]).toEqual([["text", TEXT]]);
  expect(url.hash).toBe("");

  await fillBroken(textBox(page), "Changed\n🎂 ");
  const changed = new URL(await link.getAttribute("href"));
  expect(changed.searchParams.get("text")).toBe("Changed\n🎂 ");
  // Our own address has neither.
  expect(page.url()).not.toMatch(/7700|text|Changed/);
});

test("today, yesterday and late, without a number", async ({ page, person }) => {
  await person.has(
    birthday("Amma", 11, 1, wish(TEXT)),
    birthday("Priya & Karthik", 10, 1, { occasion: "anniversary", ...wish(TEXT) }),
    birthday("Late", 9, 1, wish(TEXT)),
    star("Paati", "Margazhi", "Visakam", wish(TEXT)),
  );
  for (const [id, date, heading, day] of [
    ["r0", "2027-01-11", "Amma’s birthday is today", "Monday, 11 January"],
    ["r1", "2027-01-10", "Priya & Karthik’s anniversary was yesterday", "Sunday, 10 January"],
    ["r2", "2027-01-09", "Late’s birthday was 2 days ago", "Saturday, 9 January"],
  ]) {
    await open(page, date, id);
    await expect(title(page)).toHaveText(heading);
    await shows(page, day);
    await expect(page.getByText(TOMORROW_NOTE)).toHaveCount(0);
    await shows(page, "Choose a person or a group in WhatsApp. Your wish is already typed. You press Send there.");
    const href = await openLink(page).getAttribute("href");
    expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(new URL(href).searchParams.get("text")).toBe(TEXT);
  }
  await page.clock.setFixedTime("2027-01-03T10:00:00+05:30");
  await open(page, "2027-01-03", "r3");
  await expect(title(page)).toHaveText("Paati’s star birthday is today");
});

test("by SMS: a link on a phone, a note on a computer", async ({ page, person, isMobile }) => {
  await person.has(birthday("Appa", 12, 1, wish(TEXT, bySms)));
  await open(page);
  await expect(textBox(page)).toHaveValue(TEXT);
  await expect(button(page, "Copy wish")).toBeVisible();
  await expect(yes(page)).toBeVisible();
  if (!isMobile) {
    await shows(page, SMS_NOTE);
    const note = await page.getByText(SMS_NOTE).boundingBox();
    expect(note.y).toBeLessThan((await textBox(page).boundingBox()).y);
    await expect(openLink(page)).toHaveCount(0);
    // The same in a narrow window.
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(openLink(page)).toHaveCount(0);
    return;
  }
  await expect(page.getByText(SMS_NOTE)).toHaveCount(0);
  await expect(openLink(page)).toHaveText("Open Messages");
  await expect(openLink(page)).not.toHaveAttribute("target");
  await expect(openLink(page)).toHaveAttribute(
    "href",
    `sms:${PHONE}?body=${encodeURIComponent(TEXT)}`,
  );
  // A phone held sideways, which is as wide as a small laptop.
  await page.setViewportSize({ width: 930, height: 430 });
  await expect(openLink(page)).toBeVisible();
});

test.describe("on an iPhone", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)" });
  test("the SMS link has & instead of ?", async ({ page, person }) => {
    await person.has(birthday("Appa", 12, 1, wish(TEXT, bySms)));
    await open(page);
    await expect(openLink(page)).toHaveAttribute(
      "href",
      `sms:${PHONE}&body=${encodeURIComponent(TEXT)}`,
    );
  });
});

test("a changed wish is kept for this year only, until it is sent", async ({ page, person }) => {
  await person.has(birthday("Appa", 12, 1, wish("Saved")));
  await openList(page);
  await wishRow(page, "Appa").getByRole("link").click();
  await textBox(page).fill("Changed");
  await page.reload(); // as when Android has closed the app
  await expect(textBox(page)).toHaveValue("Changed");
  expect((await person.saved())[0].wish.text).toBe("Saved");

  // Pressing the link marks nothing.
  await openLink(page).evaluate((e) => {
    e.addEventListener("click", (event) => event.preventDefault());
    e.click();
  });
  await expect(yes(page)).toBeVisible();
  expect((await person.saved())[0].wishDoneFor).toBeUndefined();

  await yes(page).click();
  await expect(page).toHaveURL("/reminders/list");
  await expect(wishRow(page, "Appa")).toContainText("Sent");
  expect(await draft(page)).not.toContain("Changed");
  expect((await person.saved())[0]).toMatchObject({
    ...wish("Saved"),
    wishDoneFor: "2027-01-12",
  });
});

test("a changed wish no longer counts when the saved one was edited or signed out", async ({ page, person }) => {
  await person.has(birthday("Appa", 12, 1, wish("Saved")));
  await open(page);
  await textBox(page).fill("Changed");
  await person.has(birthday("Appa", 12, 1, wish("New")));
  await page.reload();
  await expect(textBox(page)).toHaveValue("New");
  await textBox(page).fill("Changed again");
  expect(await draft(page)).toContain("Changed again");
  await page.goto("/settings");
  await button(page, "Sign out").click();
  await expect(button(page, "Sign in with Google")).toBeVisible();
  expect(await draft(page)).not.toContain("Changed");
});

test("saving goes back to the page the user came from", async ({ page, person }) => {
  await person.has(birthday("Appa", 12, 1, wish()), birthday("Amma", 11, 1, wish()));
  await page.goto("/calendar");
  await wishRow(page, "Appa").getByRole("link").click();
  await yes(page).click();
  await expect(page).toHaveURL("/calendar");
  await expect(wishRow(page, "Amma")).toBeVisible();
  await expect(wishRow(page, "Appa")).toHaveCount(0);
  // Close goes back too, even when it is pressed twice.
  await wishRow(page, "Amma").getByRole("link").click();
  await button(page, "✕ Close").dblclick();
  await expect(page).toHaveURL("/calendar");
  // Opened from an address, there is no page to go back to.
  await open(page, "2027-01-11", "r1");
  await button(page, "✕ Close").click();
  await expect(page).toHaveURL("/reminders/list");
});

test("without a connection it stays, says so, and logs no number or wish", async ({ page, person }) => {
  const said = [];
  page.on("console", (message) => said.push(message.text()));
  await person.has(birthday("Appa", 12, 1, wish("Secret", byNumber)));
  await openList(page);
  await wishRow(page, "Appa").getByRole("link").click();
  await textBox(page).fill("Secret two");
  await page.context().setOffline(true);
  await yes(page).click();
  await expect(button(page, "Saving…")).toBeDisabled();
  await expect(button(page, "✕ Close")).toBeDisabled();
  await shows(page, `Could not save. ${CONNECTION}`);
  await expect(button(page, "✕ Close")).toBeEnabled();
  await expect(textBox(page)).toHaveValue("Secret two");
  await expect(openLink(page)).toBeVisible();
  expect((await person.saved())[0].wishDoneFor).toBeUndefined();
  expect(said.join("\n")).not.toMatch(/7700900123|Secret/);
  await page.context().setOffline(false);
  await yes(page).click();
  await expect(page).toHaveURL("/reminders/list");
});

test("on a slow connection, Close waits until it is saved", async ({ page, person }) => {
  await person.has(birthday("Appa", 12, 1, wish()));
  await openList(page);
  await wishRow(page, "Appa").getByRole("link").click();
  let goOn;
  await page.route(/documents:commit/, async (route) => {
    await new Promise((resolve) => (goOn = resolve));
    await route.continue();
  });
  await expect(button(page, "✕ Close")).toBeEnabled();
  await yes(page).click();
  await expect.poll(() => Boolean(goOn)).toBe(true);
  await expect(button(page, "✕ Close")).toBeDisabled();
  await expect(page).toHaveURL(/\/reminders\/wish\//);
  goOn();
  await expect(page).toHaveURL("/reminders/list");
  await expect(wishRow(page, "Appa")).toContainText("Not sent yet");
});

test("an emptied wish is not kept: the saved one is there next time", async ({ page, person }) => {
  await person.has(birthday("Appa", 12, 1, wish("Saved")));
  await openList(page);
  for (const blank of ["", " \n "]) {
    await wishRow(page, "Appa").getByRole("link").click();
    await expect(textBox(page)).toHaveValue("Saved");
    await textBox(page).fill(blank);
    await button(page, "✕ Close").click();
    await expect(page).toHaveURL("/reminders/list");
  }
  await wishRow(page, "Appa").getByRole("link").click();
  await expect(textBox(page)).toHaveValue("Saved");
});

test("a reminder deleted meanwhile can't be marked, and says so", async ({ page, person }) => {
  await person.has(birthday("Appa", 12, 1, wish()));
  await open(page);
  await expect(yes(page)).toBeVisible();
  await deleteDocument(`users/${person.uid}/reminders/r0`);
  await yes(page).click();
  await shows(page, `Could not save. ${CONNECTION}`);
  expect(await person.saved()).toEqual([]);
});

test("a wish that can't be sent shows a message and the way back", async ({ page, person }) => {
  await person.has(
    birthday("Appa", 12, 1, wish()),
    birthday("Off", 12, 1, { wish: null }),
    birthday("Old", 12, 1),
    birthday("Later", 13, 1, wish()),
  );
  const notNow = /^This wish can’t be sent now\./;
  for (const [path, message] of [
    ["nothing?for=2027-01-12", "This reminder no longer exists."],
    ["r1?for=2027-01-12", "This reminder has no wish to send."],
    ["r2?for=2027-01-12", "This reminder has no wish to send."],
    ["r0", notNow],
    ["r0?for=", notNow],
    ["r0?for=yesterday", notNow],
    ["r0?for=2026-01-12", notNow],
    ["r0?for=2027-01-11", notNow],
    ["r3?for=2027-01-13", notNow],
  ]) {
    await page.goto(`/reminders/wish/${path}`);
    await expect(page.getByText(message)).toBeVisible();
    await expect(textBox(page)).toHaveCount(0);
    await expect(yes(page)).toHaveCount(0);
  }
  await page.getByRole("link", { name: "Go to Reminders" }).click();
  await expect(page).toHaveURL("/reminders/list");
});

test("left open past midnight, it stays correct", async ({ page, person }) => {
  await person.has(birthday("Appa", 12, 1, wish()));
  await open(page);
  await textBox(page).fill("Changed");
  for (const [day, words] of [
    [12, "Appa’s birthday is today"],
    [13, "Appa’s birthday was yesterday"],
    [15, "Appa’s birthday was 3 days ago"],
  ]) {
    await page.clock.setFixedTime(`2027-01-${day}T00:00:05+05:30`);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(title(page)).toHaveText(words);
    await expect(page.getByText(TOMORROW_NOTE)).toHaveCount(0);
    await expect(textBox(page)).toHaveValue("Changed");
  }
  await page.clock.setFixedTime("2027-01-16T00:00:05+05:30");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText(/^This wish can’t be sent now\./)).toBeVisible();
});

test("already marked as sent, it can be sent again", async ({ page, person }) => {
  await person.has(birthday("Appa", 12, 1, { ...wish("Hi"), wishDoneFor: "2027-01-12" }));
  await open(page);
  await shows(page, "You marked this as sent.");
  await expect(openLink(page)).toHaveAttribute("href", "https://wa.me/?text=Hi");
  await expect(page.getByText("Did you send it?")).toHaveCount(0);
});

test("copying says so for a moment, or explains what to do", async ({ page, person }) => {
  await person.has(birthday("Appa", 12, 1, wish(TEXT)));
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async (text) => {
      if (window.blocked) throw new Error("blocked");
      window.copied = text;
    };
  });
  await open(page);
  await button(page, "Copy wish").click();
  await expect(button(page, "Copied")).toBeVisible();
  expect(await page.evaluate(() => window.copied)).toBe(TEXT);
  await expect(button(page, "Copy wish")).toBeVisible();
  await page.evaluate(() => (window.blocked = true));
  await button(page, "Copy wish").click();
  await shows(page, "Could not copy. Please select the wish and copy it yourself.");
});

test("an empty wish can't be opened or copied", async ({ page, person }) => {
  await person.has(birthday("Appa", 12, 1, wish("Hi")));
  await open(page);
  await textBox(page).fill(" ");
  await shows(page, "Please write your wish.");
  await expect(openLink(page)).toHaveCount(0);
  await expect(button(page, "Open WhatsApp")).toBeDisabled();
  await expect(button(page, "Copy wish")).toBeDisabled();
  await textBox(page).fill("Hello");
  await expect(openLink(page)).toHaveAttribute("href", "https://wa.me/?text=Hello");
});

test("nothing sticks out from 260px, with a very long name and wish", async ({ page, person }) => {
  await person.has(...manyWishes);
  const at = async (path, ready) => {
    await page.goto(path);
    await expect(ready).toBeVisible();
    for (const width of [260, 300, 320, 390]) {
      await page.setViewportSize({ width, height: 640 });
      await expectToFit(page);
    }
  };
  await at("/reminders/wish/r0?for=2027-01-12", title(page).getByText(LONG));
  await at("/reminders/wish/r2?for=2027-01-09", title(page));
  await at("/reminders/wish/r3?for=2027-01-10", title(page));
  await at("/reminders/add?edit=r2", page.getByLabel("Your wish (required)"));
  await at("/privacy", page.getByRole("heading", { level: 1 }));
});
