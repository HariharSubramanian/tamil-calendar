// Hidden wishes on the form, the calendar, the Reminders page and the page that sends
// them. After every save, the test looks in the database. Today is Monday, 11 January 2027.
import { readCollection, writeDocument } from "../support/emulators.js";
import { keyOf, unlock } from "../support/wishKeys.js";
import {
  CONNECTION,
  PHONE,
  birthday,
  button,
  dayBox,
  expect,
  field,
  hidden,
  openList,
  signIn,
  test as base,
  wish,
  wishRow,
  wishSwitch,
} from "./helpers.js";

const TEXT = "இனிய நாள்!\nSecret 🎂";
const bySms = { by: "sms", phone: PHONE };
const SMS_WISH = { by: "sms", phone: PHONE, text: TEXT };
const LOADING = "Loading your wish…";
const NOT_OPEN = `Could not open your wish. ${CONNECTION}`;
const NOT_SAVED = `Could not save your wish. ${CONNECTION}`;

const nameBox = (page) => field(page, "Name / Label");
const phoneBox = (page) => page.getByLabel(/^Phone number/);
const textBox = (page) => page.getByLabel("Your wish (required)");
const sendBox = (page) => page.getByLabel("Your wish", { exact: true });
const save = (page) => button(page, "Save Reminder").click();
const update = (page) => button(page, "Update Reminder").click();
const tryAgain = (page) => button(page, "Try again");
const shows = (page, words) => expect(page.getByText(words, { exact: true })).toBeVisible();
const onList = (page) => expect(page).toHaveURL("/reminders/list");
const openSend = (page) => page.goto("/reminders/wish/r0?for=2027-01-11");

async function openForm(page, id = "r0") {
  await page.goto(`/reminders/add?edit=${id}`);
  await expect(wishSwitch(page)).toBeVisible();
}
async function fillNew(page, text = TEXT) {
  await page.goto("/reminders/add");
  await nameBox(page).fill("Amma");
  await dayBox(page).fill("11");
  await wishSwitch(page).click();
  await textBox(page).fill(text);
}
// A promise to wait for, and the function that ends it.
function wait() {
  let goOn;
  const until = new Promise((resolve) => (goOn = resolve));
  return { until, goOn };
}

async function expectHidden({ uid, saved }, expected, id) {
  const all = await saved();
  const reminder = id ? all.find((r) => r.id === id) : all[0];
  expect(reminder.wish).toBeNull();
  expect(await unlock(uid, reminder.id, reminder.wishHidden)).toEqual(expected);
  expect(JSON.stringify(reminder)).not.toMatch(/Secret|7700/);
}

// Everything the browser keeps for the app.
const storage = (page) =>
  page.evaluate(async () => {
    const kept = [JSON.stringify(localStorage), JSON.stringify(sessionStorage), document.cookie];
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      for (const store of db.objectStoreNames) {
        const all = await new Promise((resolve, reject) => {
          const request = db.transaction(store).objectStore(store).getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        kept.push(JSON.stringify(all));
      }
      db.close();
    }
    return kept.join("\n");
  });

// In every test here: no wish, number or key in the console or in the storage.
const test = base.extend({
  person: async ({ page, person }, run) => {
    const said = [];
    page.on("console", async (message) => {
      said.push(message.text());
      for (const part of message.args()) {
        said.push(await part.evaluate((e) => (e instanceof Error ? `${e.stack} ${JSON.stringify(e)}` : JSON.stringify(e))).catch(() => ""));
      }
    });
    await run(person);
    for (const kept of [said.join("\n"), await storage(page)]) {
      expect(kept).not.toMatch(/Secret|7700|இனிய/);
      expect(kept).not.toContain(keyOf(person.uid));
    }
  },
});

for (const hide of [true, false]) {
  test.describe(`hiding is ${hide ? "on" : "off"}`, () => {
    test("new, edited, only the way of sending, and switched off", async ({ page, person, keys }) => {
      keys.hide = hide;
      const expectSaved = async (expected) => {
        if (hide) return expectHidden(person, expected);
        const [reminder] = await person.saved();
        expect(reminder.wish).toEqual(expected);
        expect(reminder.wishHidden).toBeNull();
      };
      await fillNew(page);
      await phoneBox(page).fill(PHONE);
      await save(page);
      await onList(page);
      await expectSaved({ by: "whatsapp", phone: PHONE, text: TEXT });
      const [{ id }] = await person.saved();

      await openForm(page, id);
      await expect(textBox(page)).toHaveValue(TEXT);
      await expect(phoneBox(page)).toHaveValue(PHONE);
      await textBox(page).fill("Secret two");
      await update(page);
      await onList(page);
      await expectSaved({ by: "whatsapp", phone: PHONE, text: "Secret two" });

      await openForm(page, id);
      await button(page, "SMS").click();
      await update(page);
      await onList(page);
      await expectSaved({ by: "sms", phone: PHONE, text: "Secret two" });

      await openForm(page, id);
      await wishSwitch(page).click();
      await update(page);
      await onList(page);
      const [last] = await person.saved();
      expect(last).toMatchObject({ wish: null, wishHidden: null, wishDoneFor: null });
    });

    test("only the name is changed: the wish is not in the save, and a readable one needs no key", async ({ page, person, keys }) => {
      keys.hide = hide;
      const fields = hide ? await hidden(person.uid, "r0", TEXT, bySms) : wish(TEXT, bySms);
      await person.has(birthday("Amma", 11, 1, { ...fields, wishDoneFor: "2026-01-11" }));
      await openForm(page);
      await expect(textBox(page)).toHaveValue(TEXT);
      expect(keys.calls).toHaveLength(hide ? 1 : 0);
      // Changed and changed back is not changed.
      await textBox(page).fill("Other");
      await textBox(page).fill(TEXT);
      keys.instead = "fail";
      await nameBox(page).fill("Amma 60");
      await update(page);
      await onList(page);
      expect(keys.calls).toHaveLength(hide ? 1 : 0);
      const [saved] = await person.saved();
      expect(saved).toMatchObject({ label: "Amma 60", ...fields, wishDoneFor: "2026-01-11" });
      expect("wishHidden" in saved).toBe(hide);
    });
  });
}

test("reminders without a wish never ask for a key", async ({ page, person, keys }) => {
  keys.instead = "fail";
  await person.has(birthday("Amma", 11, 1), birthday("Appa", 12, 1, { wish: null, wishHidden: null }));
  await page.goto("/reminders/add");
  await nameBox(page).fill("New");
  await dayBox(page).fill("20");
  await save(page);
  await onList(page);
  for (const id of ["r0", "r1"]) {
    await openForm(page, id);
    await expect(wishSwitch(page)).not.toBeChecked();
    await nameBox(page).fill(`Changed ${id}`);
    await update(page);
    await onList(page);
  }
  expect((await person.saved()).map((r) => r.label).sort()).toEqual(["Changed r0", "Changed r1", "New"]);
  expect(keys.calls).toEqual([]);
});

test("the calendar and the Reminders page show hidden wishes without a key", async ({ page, person, keys }) => {
  keys.instead = "fail";
  await person.has(birthday("Amma", 11, 1, await hidden(person.uid, "r0", TEXT)));
  await page.goto("/calendar");
  await expect(wishRow(page, "Amma")).toContainText("Birthday is today");
  await openList(page);
  await expect(wishRow(page, "Amma")).toContainText("Send wish");
  expect(keys.calls).toEqual([]);
});

test("the send page opens the wish, keeps a draft, and marks it as sent", async ({ page, person, keys, isMobile }) => {
  const saved = await hidden(person.uid, "r0", "Saved", bySms);
  await person.has(birthday("Amma", 11, 1, saved));
  await openList(page);
  await wishRow(page, "Amma").getByRole("link").click();
  await expect(sendBox(page)).toHaveValue("Saved");
  if (isMobile) {
    await expect(page.getByRole("link", { name: "Open Messages" })).toHaveAttribute("href", `sms:${PHONE}?body=Saved`);
  }
  await sendBox(page).fill("Changed");
  await page.reload();
  await expect(sendBox(page)).toHaveValue("Changed");
  // Locked again, as after a save: the text is the same, so the draft still counts.
  await writeDocument(`users/${person.uid}/reminders/r0`, {
    ...birthday("Amma", 11, 1),
    createdAt: new Date(),
    ...(await hidden(person.uid, "r0", "Saved", bySms)),
  });
  await page.reload();
  await expect(sendBox(page)).toHaveValue("Changed");
  const [before] = await person.saved();
  await button(page, "Yes, I’ve sent it").click();
  await onList(page);
  await expect(wishRow(page, "Amma")).toContainText("Sent");
  const [after] = await person.saved();
  expect(after).toMatchObject({ wish: null, wishHidden: before.wishHidden, wishDoneFor: "2027-01-11" });
  expect(keys.calls.length).toBe(3); // one for each time the page was loaded
});

test("on the send page the key fails, then works", async ({ page, person, keys }) => {
  await person.has(birthday("Amma", 11, 1, await hidden(person.uid, "r0", TEXT)));
  for (const instead of ["fail", "offline"]) {
    keys.instead = instead;
    await openSend(page);
    await shows(page, NOT_OPEN);
    await expect(sendBox(page)).toHaveCount(0);
    await expect(button(page, "Yes, I’ve sent it")).toHaveCount(0);
    await tryAgain(page).click();
    await shows(page, NOT_OPEN);
    keys.instead = null;
    await tryAgain(page).click();
    await expect(sendBox(page)).toHaveValue(TEXT);
  }
  keys.instead = "fail";
  await openSend(page);
  await shows(page, NOT_OPEN);
  await button(page, "✕ Close").click();
  await onList(page);
});

test("while a wish is loading, the rest can be changed and saved", async ({ page, person, keys }) => {
  const fields = await hidden(person.uid, "r0", TEXT, bySms);
  await person.has(birthday("Amma", 11, 1, fields));
  const { until, goOn } = wait();
  keys.instead = until;
  await openForm(page);
  await expect(wishSwitch(page)).toBeChecked();
  await shows(page, LOADING);
  await expect(textBox(page)).toHaveCount(0);
  await nameBox(page).fill("Amma 60");
  await update(page);
  await onList(page);
  expect((await person.saved())[0]).toMatchObject({ label: "Amma 60", ...fields });
  // What was typed stays when the wish arrives.
  await openForm(page);
  await shows(page, LOADING);
  await nameBox(page).fill("Amma 61");
  goOn();
  await expect(textBox(page)).toHaveValue(TEXT);
  await expect(nameBox(page)).toHaveValue("Amma 61");
});

test("on the form the key fails: nothing typed is lost, and trying again works", async ({ page, person, keys }) => {
  const fields = await hidden(person.uid, "r0", TEXT, bySms);
  await person.has(birthday("Amma", 11, 1, fields));
  keys.instead = "fail";
  await openForm(page);
  await shows(page, NOT_OPEN);
  await expect(wishSwitch(page)).toBeChecked();
  await nameBox(page).fill("Amma 60");
  await tryAgain(page).click();
  await shows(page, NOT_OPEN);
  // Off and on again is not a new wish.
  await wishSwitch(page).click();
  await expect(page.getByText(NOT_OPEN)).toHaveCount(0);
  await wishSwitch(page).click();
  await shows(page, NOT_OPEN);
  await update(page);
  await onList(page);
  expect((await person.saved())[0]).toMatchObject({ label: "Amma 60", ...fields });

  await openForm(page);
  await shows(page, NOT_OPEN);
  await nameBox(page).fill("Amma 61");
  keys.instead = null;
  keys.hide = true;
  await tryAgain(page).click();
  await expect(textBox(page)).toHaveValue(TEXT);
  await expect(nameBox(page)).toHaveValue("Amma 61");
  await textBox(page).fill("Secret two");
  await update(page);
  await onList(page);
  await expectHidden(person, { ...SMS_WISH, text: "Secret two" });
});

test("a wish that can't be opened can still be switched off", async ({ page, person, keys }) => {
  await person.has(birthday("Amma", 11, 1, { ...(await hidden(person.uid, "r0", TEXT)), wishDoneFor: "2027-01-11" }));
  keys.instead = "fail";
  await openForm(page);
  await shows(page, NOT_OPEN);
  await wishSwitch(page).click();
  await update(page);
  await onList(page);
  expect((await person.saved())[0]).toMatchObject({ wish: null, wishHidden: null, wishDoneFor: null });
});

for (const hide of [true, false]) {
  test(`without an answer a wish is never saved, and trying again adds only one (hiding ${hide ? "on" : "off"})`, async ({ page, person, keys }) => {
    await fillNew(page);
    keys.hide = hide;
    for (const instead of ["fail", "offline"]) {
      keys.instead = instead;
      await save(page);
      await shows(page, NOT_SAVED);
      await expect(textBox(page)).toHaveValue(TEXT);
      await expect(nameBox(page)).toHaveValue("Amma");
      expect(await person.saved()).toEqual([]);
    }
    // The save arrives, but its answer gets lost.
    keys.instead = null;
    await page.route(/documents:commit/, async (route) => {
      await route.fetch();
      await route.abort();
    });
    await save(page);
    await shows(page, `Could not save. ${CONNECTION}`);
    await page.unroute(/documents:commit/);
    await textBox(page).fill("Secret two");
    await save(page);
    await onList(page);
    expect(await person.saved()).toHaveLength(1);
    const expected = { by: "whatsapp", phone: null, text: "Secret two" };
    if (hide) await expectHidden(person, expected);
    else expect((await person.saved())[0]).toMatchObject({ wish: expected, wishHidden: null });
  });
}

test("a changed wish whose answer got lost can be changed back", async ({ page, person, keys }) => {
  keys.hide = true;
  await person.has(birthday("Amma", 11, 1, await hidden(person.uid, "r0", TEXT, bySms)));
  await openForm(page);
  await textBox(page).fill("Secret two");
  await page.route(/documents:commit/, async (route) => {
    await route.fetch();
    await route.abort();
  });
  await update(page);
  await shows(page, `Could not save. ${CONNECTION}`);
  await expectHidden(person, { ...SMS_WISH, text: "Secret two" });
  await page.unroute(/documents:commit/);
  await textBox(page).fill(TEXT);
  await update(page);
  await onList(page);
  await expectHidden(person, SMS_WISH);
});

test("a wish switched off, whose answer got lost, can be switched on again", async ({ page, person, keys }) => {
  const fields = await hidden(person.uid, "r0", TEXT, bySms);
  await person.has(birthday("Amma", 11, 1, fields));
  keys.instead = "fail";
  await openForm(page);
  await wishSwitch(page).click();
  await page.route(/documents:commit/, async (route) => {
    await route.fetch();
    await route.abort();
  });
  await update(page);
  await shows(page, `Could not save. ${CONNECTION}`);
  expect((await person.saved())[0].wishHidden).toBeNull();
  await page.unroute(/documents:commit/);
  await wishSwitch(page).click();
  await shows(page, NOT_OPEN);
  await update(page);
  await onList(page);
  expect((await person.saved())[0]).toMatchObject(fields);
});

for (const hide of [true, false]) {
  test(`a new wish whose answer got lost can be switched off again (hiding ${hide ? "on" : "off"})`, async ({ page, person, keys }) => {
    keys.hide = hide;
    await person.has(birthday("Amma", 11, 1));
    await openForm(page);
    await wishSwitch(page).click();
    await button(page, "SMS").click();
    await phoneBox(page).fill(PHONE);
    await textBox(page).fill(TEXT);
    await page.route(/documents:commit/, async (route) => {
      await route.fetch();
      await route.abort();
    });
    await update(page);
    await shows(page, `Could not save. ${CONNECTION}`);
    // It did arrive.
    if (hide) await expectHidden(person, SMS_WISH);
    else expect((await person.saved())[0]).toMatchObject({ wish: SMS_WISH, wishHidden: null });
    await page.unroute(/documents:commit/);
    await wishSwitch(page).click();
    await update(page);
    await onList(page);
    expect((await person.saved())[0]).toMatchObject({ wish: null, wishHidden: null });
  });
}

test("after 15 seconds without an answer it gives up, and a late answer changes nothing", async ({ page, person, keys }) => {
  await person.has(birthday("Amma", 11, 1, await hidden(person.uid, "r0", TEXT)));
  const { until, goOn } = wait();
  keys.instead = until;
  await openForm(page);
  await shows(page, LOADING);
  const started = Date.now();
  await shows(page, NOT_OPEN);
  expect(Date.now() - started).toBeGreaterThan(12_000);
  expect(Date.now() - started).toBeLessThan(18_000);
  goOn();
  await page.waitForTimeout(300);
  await shows(page, NOT_OPEN);
  keys.instead = null;
  await tryAgain(page).click();
  await expect(textBox(page)).toHaveValue(TEXT);
});

test("the setting changes while a form is open: the save uses the new one", async ({ page, person, keys }) => {
  await person.has(birthday("Amma", 11, 1, await hidden(person.uid, "r0", TEXT, bySms)));
  for (const [hide, text] of [[false, "Secret two"], [true, "Secret three"]]) {
    keys.hide = !hide;
    await openForm(page);
    await expect(textBox(page)).not.toHaveValue("");
    keys.hide = hide;
    await textBox(page).fill(text);
    await update(page);
    await onList(page);
    const expected = { ...SMS_WISH, text };
    if (hide) await expectHidden(person, expected);
    else expect((await person.saved())[0]).toMatchObject({ wish: expected, wishHidden: null });
  }
});

test("two open forms: a new name doesn't bring the older wish back", async ({ page, person, keys, context }) => {
  keys.hide = true;
  await person.has(birthday("Amma", 11, 1, await hidden(person.uid, "r0", TEXT, bySms)));
  const second = await context.newPage();
  await second.clock.setFixedTime("2027-01-11T10:00:00+05:30");
  for (const form of [page, second]) {
    await openForm(form);
    await expect(textBox(form)).toHaveValue(TEXT);
  }
  await textBox(second).fill("Secret two");
  await update(second);
  await onList(second);
  await nameBox(page).fill("Amma 60");
  await update(page);
  await onList(page);
  expect((await person.saved())[0].label).toBe("Amma 60");
  await expectHidden(person, { ...SMS_WISH, text: "Secret two" });

  // And one that was removed stays removed.
  for (const form of [page, second]) {
    await openForm(form);
    await expect(textBox(form)).toHaveValue("Secret two");
  }
  await wishSwitch(second).click();
  await update(second);
  await onList(second);
  await nameBox(page).fill("Amma 61");
  await update(page);
  await onList(page);
  expect((await person.saved())[0]).toMatchObject({ label: "Amma 61", wish: null, wishHidden: null });
  await second.close();
});

test("an old page saved a readable wish beside the hidden one: the readable one counts", async ({ page, person, keys }) => {
  const both = { ...(await hidden(person.uid, "r0", "Older", bySms)), ...wish(TEXT, bySms) };
  await person.has(birthday("Amma", 11, 1, both));
  await openSend(page);
  await expect(sendBox(page)).toHaveValue(TEXT);
  await openForm(page);
  await expect(textBox(page)).toHaveValue(TEXT);
  expect(keys.calls).toEqual([]);
  keys.hide = true;
  await textBox(page).fill("Secret two");
  await update(page);
  await onList(page);
  await expectHidden(person, { ...SMS_WISH, text: "Secret two" });
  // Switching off removes both.
  await person.has(birthday("Amma", 11, 1, both));
  await openForm(page);
  await wishSwitch(page).click();
  await update(page);
  await onList(page);
  expect((await person.saved())[0]).toMatchObject({ wish: null, wishHidden: null });
});

test("another user in the same browser gets their own key", async ({ page, person, keys }) => {
  keys.hide = true;
  await person.has(birthday("Amma", 11, 1, await hidden(person.uid, "r0", TEXT)));
  await openForm(page);
  await expect(textBox(page)).toHaveValue(TEXT);
  // Without loading the page again, so that anything kept in memory is still there.
  await button(page, "✕ Close").click();
  await page.getByRole("link", { name: "Settings" }).click();
  await button(page, "Sign out").click();
  await expect(button(page, "Sign in with Google")).toBeVisible();
  const google = { sub: `second-${person.uid}`, email: "second@example.com", name: "Ravi", email_verified: true };
  const uid = await page.evaluate((g) => window.signInForTest(g), google);
  await page.getByRole("link", { name: "+ Add", exact: true }).first().click();
  await nameBox(page).fill("Appa");
  await dayBox(page).fill("11");
  await wishSwitch(page).click();
  await textBox(page).fill("Secret two");
  await save(page);
  await onList(page);
  const saved = () => readCollection(`users/${uid}/reminders`);
  await expectHidden({ uid, saved }, { by: "whatsapp", phone: null, text: "Secret two" });
  await expectHidden(person, { by: "whatsapp", phone: null, text: TEXT });
  expect(await storage(page)).not.toContain(keyOf(uid));
});

test("signing out while the key is on its way saves nothing", async ({ page, person, keys, context }) => {
  await fillNew(page);
  const { until, goOn } = wait();
  keys.instead = until;
  await save(page);
  await expect.poll(() => keys.calls.length).toBe(1);
  // In another tab, which signs this one out too, and somebody else signs in there.
  const second = await context.newPage();
  await second.goto("/settings");
  await button(second, "Sign out").click();
  await expect(button(second, "Sign in with Google")).toBeVisible();
  await expect(button(page, "Sign in with Google")).toBeVisible();
  const other = await signIn(second, `third-${person.uid}`);
  goOn();
  await page.waitForTimeout(500);
  expect(await person.saved()).toEqual([]);
  expect(await other.saved()).toEqual([]);
  await second.close();
});
