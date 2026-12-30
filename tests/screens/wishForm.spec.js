// "Save a wish to send" on the form.
import {
  CONNECTION,
  birthday,
  button,
  card,
  dayBox,
  earlyBox,
  emailSwitch,
  expect,
  expectToFit,
  field,
  fillBroken,
  test,
  wish,
  wishSwitch,
} from "./helpers.js";

const phoneBox = (page) => page.getByLabel(/^Phone number/);
const textBox = (page) => page.getByLabel("Your wish (required)");
const save = (page) => button(page, "Save Reminder").click();
const update = (page) => button(page, "Update Reminder").click();
const chosen = (page, name) => expect(button(page, name)).toHaveAttribute("aria-pressed", "true");

async function openForm(page, id) {
  await page.goto(`/reminders/add${id ? `?edit=${id}` : ""}`);
  await expect(wishSwitch(page)).toBeVisible();
}
async function fillForm(page) {
  await openForm(page);
  await field(page, "Name / Label").fill("Amma");
  await dayBox(page).fill("15");
}
const onList = (page) => expect(page).toHaveURL("/reminders/list");

test("the note to myself has its new words, and the wish starts off", async ({ page, person }) => {
  await fillForm(page);
  await expect(page.getByText("Alert Message")).toHaveCount(0);
  const note = page.getByLabel("Note to myself (optional)");
  await expect(note).toHaveAttribute("placeholder", "e.g. Order a cake");
  await expect(note).toHaveAccessibleDescription(
    "Shown on your calendar and in your reminder email. It isn’t part of the wish.",
  );
  await expect(wishSwitch(page)).not.toBeChecked();
  await expect(wishSwitch(page)).toHaveAccessibleDescription(
    "Send it by WhatsApp or SMS. You press Send yourself.",
  );
  const email = await emailSwitch(page).boundingBox();
  const box = await wishSwitch(page).boundingBox();
  expect(box.y).toBeGreaterThan(email.y + email.height);
  await expect(textBox(page)).toHaveCount(0);
  await save(page);
  await onList(page);
  const [saved] = await person.saved();
  expect(saved.wish).toBeNull();
  expect(saved).not.toHaveProperty("wishDoneFor");
});

test("a WhatsApp wish with a number", async ({ page, person }) => {
  await fillForm(page);
  await wishSwitch(page).click();
  await chosen(page, "WhatsApp");
  await expect(page.getByText("Phone number (optional)")).toBeVisible();
  await expect(phoneBox(page)).toHaveAttribute("type", "tel");
  await expect(textBox(page)).toHaveAttribute("placeholder", "e.g. Happy birthday Amma!");
  for (const words of [
    "Leave it blank to choose a person or a group in WhatsApp each time.",
    "For another country, start with + and its code.",
    "Every year, a “Send wish” button shows on your calendar from the day before.",
    "If you turn this off and save, the number and wish are deleted.",
  ]) {
    await expect(page.getByText(words, { exact: true })).toBeVisible();
  }
  // The number is shown under the box only when it differs from what is typed.
  const number = page.getByText("+91 98765 43210", { exact: true });
  await phoneBox(page).fill("+91 98765 43210");
  await expect(number).toHaveCount(0);
  await phoneBox(page).fill("+91 (0)98765 43210");
  await expect(number).toBeVisible();
  await phoneBox(page).fill("098765-43210");
  await expect(number).toBeVisible();
  await textBox(page).fill("  இனிய நாள்!\nAmma & Appa 🎂 ");
  await expectToFit(page);
  await save(page);
  await onList(page);
  const [saved] = await person.saved();
  expect(saved.wish).toEqual({
    by: "whatsapp",
    phone: "+919876543210",
    text: "இனிய நாள்!\nAmma & Appa 🎂",
  });
  expect(saved).not.toHaveProperty("wishDoneFor");
});

test("a WhatsApp wish without a number", async ({ page, person }) => {
  await fillForm(page);
  await wishSwitch(page).click();
  await textBox(page).fill("Hi");
  await save(page);
  await onList(page);
  expect((await person.saved())[0].wish).toEqual({ by: "whatsapp", phone: null, text: "Hi" });
});

test("mistakes are explained beside their box, which gets the focus", async ({ page, person }) => {
  await fillForm(page);
  await wishSwitch(page).click();
  const number = "Please check this phone number.";
  const needed = "Please enter a phone number for SMS.";
  const empty = "Please write your wish.";

  await textBox(page).fill("  \n ");
  await save(page);
  await expect(textBox(page)).toBeFocused();
  await expect(textBox(page)).toHaveAccessibleDescription(empty);
  await expect(page.getByText(empty)).toBeVisible();

  await phoneBox(page).fill("98765 43210, 98765 43211");
  await save(page);
  await expect(phoneBox(page)).toBeFocused();
  await expect(phoneBox(page)).toHaveAccessibleDescription(new RegExp(`^${number}`));
  await expect(page.getByText(empty)).toBeVisible();
  // The message is between its own box and the next one.
  const message = await page.getByText(number).boundingBox();
  expect(message.y).toBeGreaterThan((await phoneBox(page).boundingBox()).y);
  expect(message.y).toBeLessThan((await textBox(page).boundingBox()).y);

  await textBox(page).fill("Hi");
  await expect(page.getByText(empty)).toHaveCount(0);
  await phoneBox(page).fill("");
  await expect(page.getByText(number)).toHaveCount(0);
  await button(page, "SMS").click();
  await expect(page.getByText("Phone number (required)")).toBeVisible();
  await expect(page.getByText(/^Leave it blank/)).toHaveCount(0);
  await expect(page.getByText("For another country, start with + and its code.")).toBeVisible();
  await save(page);
  await expect(phoneBox(page)).toBeFocused();
  await expect(page.getByText(needed)).toBeVisible();
  expect(await person.saved()).toEqual([]);

  await button(page, "WhatsApp").click(); // which needs no number
  await expect(page.getByText(needed)).toHaveCount(0);
  await button(page, "SMS").click();
  await phoneBox(page).fill("+44 (0)7700 900123");
  await expect(page.getByText("+447700900123", { exact: true })).toBeVisible();
  await save(page);
  await onList(page);
  expect((await person.saved())[0].wish).toEqual({ by: "sms", phone: "+447700900123", text: "Hi" });
});

test("the characters left are shown in the last 100, and 500 is the most", async ({ page, person }) => {
  await fillForm(page);
  await wishSwitch(page).click();
  const left = page.getByText(/characters? left$/);
  await textBox(page).fill("a".repeat(399));
  await expect(left).toHaveCount(0);
  await textBox(page).press("End");
  await textBox(page).pressSequentially("b");
  await expect(left).toHaveText("100 characters left");
  await textBox(page).fill("a".repeat(499));
  await expect(left).toHaveText("1 character left");
  await textBox(page).press("End");
  await textBox(page).pressSequentially("xyz");
  await expect(left).toHaveText("0 characters left");
  await save(page);
  await onList(page);
  expect((await person.saved())[0].wish.text).toBe(`${"a".repeat(499)}x`);
});

test("half an emoji at the limit is left out, and the rest is saved", async ({ page, person }) => {
  await fillForm(page);
  await wishSwitch(page).click();
  await fillBroken(textBox(page), "Hi ");
  await save(page);
  await onList(page);
  expect((await person.saved())[0].wish.text).toBe("Hi");
});

test("editing: off and on again keeps what was typed; off and saved deletes it", async ({ page, person }) => {
  await person.has(
    birthday("Amma", 15, 1, {
      ...wish("Hi Amma", { by: "sms", phone: "+919876543210" }),
      wishDoneFor: "2026-01-15",
    }),
  );
  await openForm(page, "r0");
  await expect(wishSwitch(page)).toBeChecked();
  await chosen(page, "SMS");
  await expect(phoneBox(page)).toHaveValue("+91 98765 43210");
  await expect(page.getByText("+91 98765 43210", { exact: true })).toHaveCount(0);
  await expect(textBox(page)).toHaveValue("Hi Amma");

  await textBox(page).fill("Hello");
  await wishSwitch(page).click();
  await expect(textBox(page)).toHaveCount(0);
  await wishSwitch(page).click();
  await chosen(page, "SMS");
  await expect(phoneBox(page)).toHaveValue("+91 98765 43210");
  await expect(textBox(page)).toHaveValue("Hello");
  await update(page);
  await onList(page);
  expect((await person.saved())[0]).toMatchObject({
    wish: { by: "sms", phone: "+919876543210", text: "Hello" },
    wishDoneFor: "2026-01-15", // the form leaves it alone
  });

  await openForm(page, "r0");
  await wishSwitch(page).click();
  await update(page);
  await onList(page);
  const [saved] = await person.saved();
  expect(saved).toMatchObject({ label: "Amma", wish: null, wishDoneFor: null });
  expect(JSON.stringify(saved)).not.toMatch(/98765|Hello/);
});

test("a reminder from v1.5.7 stays as it is until it is edited", async ({ page, person }) => {
  await person.has(birthday("Amma", 15, 1));
  await page.goto("/reminders/list");
  await expect(card(page, "Amma")).toBeVisible();
  await expect.poll(async () => Boolean((await person.saved())[0].occurrences)).toBe(true);
  expect(await person.saved()).toEqual([
    expect.not.objectContaining({ wish: expect.anything() }),
  ]);
  expect(Object.keys((await person.saved())[0])).not.toContain("wish");
  await openForm(page, "r0");
  await expect(wishSwitch(page)).not.toBeChecked();
  await wishSwitch(page).click();
  await textBox(page).fill("Hi");
  await update(page);
  await onList(page);
  expect((await person.saved())[0].wish).toEqual({ by: "whatsapp", phone: null, text: "Hi" });
});

test("without a connection nothing is lost, and the console has no number or wish", async ({ page, person }) => {
  const said = [];
  page.on("console", async (message) => {
    said.push(message.text());
    for (const part of message.args()) {
      said.push(JSON.stringify(await part.jsonValue().catch(() => "")));
    }
  });
  await fillForm(page);
  await wishSwitch(page).click();
  await phoneBox(page).fill("9876543210");
  await textBox(page).fill("Secret");
  await page.context().setOffline(true);
  await save(page);
  await expect(page.getByText(`Could not save. ${CONNECTION}`)).toBeVisible();
  await expect(phoneBox(page)).toHaveValue("9876543210");
  await expect(textBox(page)).toHaveValue("Secret");
  await expect.poll(() => said.length).toBeGreaterThan(0);
  expect(said.join("\n")).not.toMatch(/98765|Secret/);
  await page.context().setOffline(false);
  await save(page);
  await onList(page);
  expect(await person.saved()).toHaveLength(1);
});

test("the switch and the choices work from the keyboard", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await openForm(page);
  await emailSwitch(page).focus();
  await page.keyboard.press("Tab");
  await expect(earlyBox(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(wishSwitch(page)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(wishSwitch(page)).toBeChecked();
  for (const box of [button(page, "WhatsApp"), button(page, "SMS"), phoneBox(page), textBox(page)]) {
    await page.keyboard.press("Tab");
    await expect(box).toBeFocused();
  }
});
