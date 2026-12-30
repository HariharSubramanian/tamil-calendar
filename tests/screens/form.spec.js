import {
  birthday,
  button,
  card,
  dayBox,
  earlyBox,
  editButton,
  emailSwitch,
  expect,
  expectToFit,
  field,
  monthBox,
  openList,
  star,
  test,
} from "./helpers.js";

const save = (page) => button(page, "Save Reminder").click();
const update = (page) => button(page, "Update Reminder").click();

async function openForm(page) {
  await page.goto("/reminders/add");
  await expect(page.getByRole("heading", { name: "Add a Reminder" })).toBeVisible();
}

async function openEdit(page, label) {
  await openList(page);
  await editButton(page, label).click();
  await expect(button(page, "Update Reminder")).toBeVisible();
}

test.describe("add", () => {
  test("a birthday", async ({ page, person }) => {
    await openForm(page);
    await expectToFit(page);
    await field(page, "Name / Label").fill("  Amma ");
    await dayBox(page).fill("15");
    await monthBox(page).selectOption("January");
    await field(page, "Birth Year").fill("1965");
    await expect(emailSwitch(page)).toBeChecked();
    await save(page);
    await expect(card(page, "Amma")).toContainText("15 January · turning 62");
    expect(await person.saved()).toEqual([
      expect.objectContaining({
        type: "dob",
        occasion: "birthday",
        label: "Amma",
        day: 15,
        month: 1,
        year: 1965,
        alertMessage: "Amma's birthday!",
        emailMe: true,
        earlyDays: null,
        occurrences: ["2027-01-15", "2028-01-15", "2029-01-15", "2030-01-15", "2031-01-15"],
      }),
    ]);
  });

  test("an anniversary, with its own message and email off", async ({ page, person }) => {
    await openForm(page);
    await field(page, "Name / Label").fill("Wedding");
    await button(page, "💍 Anniversary").click();
    await dayBox(page).fill("20");
    await monthBox(page).selectOption("June");
    await field(page, "Year of the event").fill("2010");
    await field(page, "Note to myself").fill("Buy flowers");
    await emailSwitch(page).click();
    await save(page);
    await expect(card(page, "Wedding")).toContainText("20 June · 17th anniversary");
    await expect(card(page, "Wedding")).toContainText("Email off");
    expect((await person.saved())[0]).toMatchObject({
      occasion: "anniversary",
      day: 20,
      month: 6,
      year: 2010,
      alertMessage: "Buy flowers",
      emailMe: false,
    });
  });

  test("a Tamil star birthday", async ({ page, person }) => {
    await openForm(page);
    await button(page, "Tamil (Star) Birthday").click();
    await expectToFit(page);
    await field(page, "Name / Label").fill("Paati");
    await field(page, "Tamil Month").selectOption("Margazhi");
    await field(page, "Star / Nakshatram").selectOption("Visakam");
    await expect(button(page, "Second date")).toHaveAttribute("aria-pressed", "true");
    await button(page, "Both dates").click();
    await save(page);
    await expect(card(page, "Paati")).toContainText("மார்கழி · விசாகம்");
    await expect(card(page, "Paati")).toContainText("24 December");
    const [stored] = await person.saved();
    expect(stored).toMatchObject({
      type: "tamil",
      tamilMonth: "Margazhi",
      tamilStar: "Visakam",
      starRepeat: "both",
      alertMessage: "Paati's star birthday!",
      emailMe: true,
    });
    expect(stored.occurrences[0]).toBe("2027-12-24");
    expect(stored).not.toHaveProperty("day");
  });

  test("mistakes are explained and nothing is saved", async ({ page, person }) => {
    await openForm(page);
    const name = field(page, "Name / Label");
    const day = dayBox(page);
    const year = field(page, "Birth Year");
    const says = async (text) => {
      await save(page);
      await expect(page.getByText(text)).toBeVisible();
    };
    await says("Please enter a label / name.");
    await name.fill("Amma");
    await says("Please enter a valid day (1–31).");
    await day.fill("31");
    await monthBox(page).selectOption("April");
    await says("April has only 30 days.");
    await day.fill("29");
    await monthBox(page).selectOption("February");
    await year.fill("90");
    await says("Please enter the year with 4 digits, e.g. 1990.");
    await year.fill("2028");
    await says("The birth year can’t be in the future.");
    await year.fill("1990");
    await says("There is no 29 February in 1990. Please check the date.");
    expect(await person.saved()).toEqual([]);
    await year.fill("1992");
    await save(page);
    await expect(card(page, "Amma")).toContainText("29 February 2028");
    expect(await person.saved()).toHaveLength(1);
  });

  test("closing without saving saves nothing", async ({ page, person }) => {
    await openForm(page);
    await field(page, "Name / Label").fill("Nobody");
    await button(page, "✕ Close").click();
    await expect(page).toHaveURL("/calendar");
    expect(await person.saved()).toEqual([]);
  });
});

test.describe("edit", () => {
  test("a birthday becomes an anniversary, and its automatic message follows", async ({ page, person }) => {
    await person.has(birthday("Amma", 15, 1, { year: 1965, emailMe: false }));
    await openEdit(page, "Amma");
    await expect(field(page, "Name / Label")).toHaveValue("Amma");
    await expect(dayBox(page)).toHaveValue("15");
    await expect(monthBox(page)).toHaveValue("1");
    await expect(field(page, "Birth Year")).toHaveValue("1965");
    await expect(field(page, "Note to myself")).toHaveValue("");
    await expect(emailSwitch(page)).not.toBeChecked();
    await expect(button(page, "Tamil (Star) Birthday")).toBeDisabled();

    await field(page, "Name / Label").fill("Amma & Appa");
    await button(page, "💍 Anniversary").click();
    await dayBox(page).fill("16");
    await update(page);
    await expect(card(page, "Amma & Appa")).toContainText("16 January · 62nd anniversary");
    const all = await person.saved();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      occasion: "anniversary",
      label: "Amma & Appa",
      day: 16,
      month: 1,
      year: 1965,
      alertMessage: "Amma & Appa's anniversary!",
      emailMe: false,
    });
    expect(all[0].occurrences[0]).toBe("2027-01-16");
  });

  test("a star birthday keeps its message, and gets new dates", async ({ page, person }) => {
    await person.has(
      star("Paati", "Margazhi", "Visakam", {
        starRepeat: "first",
        alertMessage: "Call Paati",
        emailMe: true,
      }),
    );
    await openEdit(page, "Paati");
    await expect(field(page, "Tamil Month")).toHaveValue("Margazhi");
    await expect(field(page, "Star / Nakshatram")).toHaveValue("Visakam");
    await expect(button(page, "First date")).toHaveAttribute("aria-pressed", "true");
    await expect(field(page, "Note to myself")).toHaveValue("Call Paati");
    await expect(button(page, "Date / Anniversary")).toBeDisabled();

    await field(page, "Tamil Month").selectOption("Thai");
    await field(page, "Star / Nakshatram").selectOption("Swathi");
    await emailSwitch(page).click();
    await update(page);
    await expect(card(page, "Paati")).toContainText("29 January");
    await expect(card(page, "Paati")).toContainText("Email off");
    const all = await person.saved();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      tamilMonth: "Thai",
      tamilStar: "Swathi",
      starRepeat: "first",
      alertMessage: "Call Paati",
      emailMe: false,
    });
    expect(all[0].occurrences[0]).toBe("2027-01-29");
  });

  test("an old reminder without newer settings gets the defaults", async ({ page, person }) => {
    const old = star("Paati", "Thai", "Swathi");
    delete old.starRepeat;
    await person.has(old);
    await openEdit(page, "Paati");
    await expect(button(page, "Second date")).toHaveAttribute("aria-pressed", "true");
    await expect(emailSwitch(page)).toBeChecked();
    await update(page);
    await expect(card(page, "Paati")).toBeVisible();
    expect((await person.saved())[0]).toMatchObject({
      starRepeat: "second",
      emailMe: true,
    });
  });

  test("a reminder that no longer exists shows a message, not a blank form", async ({ page, person }) => {
    expect(person.uid).toBeTruthy();
    await page.goto("/reminders/add?edit=gone");
    await expect(page.getByText(/^Reminder not found\./)).toBeVisible();
    await expect(button(page, "Update Reminder")).toHaveCount(0);
  });
});

// Today is Monday 11 January 2027.
test.describe("an early email", () => {
  const PLAN = "Gives you time to plan a gift or a visit.";
  const TOO_LATE =
    "It’s too late for an early email this time. You will still get one on the day.";
  const says = (page, words) =>
    expect(page.getByText(words, { exact: true })).toBeVisible();

  test("starts at Off, and says when it comes", async ({ page, person }) => {
    await openForm(page);
    await expect(earlyBox(page)).toHaveValue("");
    await expect(earlyBox(page).locator("option")).toHaveText([
      "Off",
      "1 day before",
      "3 days before",
      "1 week before",
      "2 weeks before",
      "1 month before",
    ]);
    await says(page, PLAN);
    await expect(earlyBox(page)).toHaveAccessibleDescription(PLAN);

    await earlyBox(page).selectOption("1 week before");
    await expect(page.getByText(PLAN)).toHaveCount(0);
    await expect(page.getByText(/early email/)).toHaveCount(0); // no date yet
    await field(page, "Name / Label").fill("Amma");
    await dayBox(page).fill("20");
    await says(page, "Next early email: Wednesday, 13 January.");
    await dayBox(page).fill("18");
    await says(page, "Next early email: Monday, 11 January.");
    await dayBox(page).fill("17");
    await says(page, TOO_LATE);
    await dayBox(page).fill("31");
    await monthBox(page).selectOption("April");
    await expect(page.getByText(/early email/)).toHaveCount(0);
    await dayBox(page).fill("5");
    await monthBox(page).selectOption("January");
    await says(page, "Next early email: Wednesday, 29 December.");
    await earlyBox(page).selectOption("1 day before");
    await says(page, "Next early email: Tuesday, 4 January 2028.");
    await earlyBox(page).selectOption("1 month before");
    await says(page, "Next early email: Monday, 6 December.");
    await expectToFit(page);
    await save(page);
    await expect(card(page, "Amma")).toBeVisible();
    expect((await person.saved())[0]).toMatchObject({ emailMe: true, earlyDays: 30 });
  });

  test("of a star follows the chosen date, and only the first of both", async ({ page, person }) => {
    expect(person.uid).toBeTruthy();
    await openForm(page);
    await button(page, "Tamil (Star) Birthday").click();
    // On 16 January and 12 February.
    await field(page, "Tamil Month").selectOption("Thai");
    await field(page, "Star / Nakshatram").selectOption("Ashwini");
    await earlyBox(page).selectOption("1 day before");
    const [first, second] = ["Friday, 15 January", "Thursday, 11 February"];
    await says(page, `Next early email: ${second}.`);
    await button(page, "First date").click();
    await says(page, `Next early email: ${first}.`);
    await button(page, "Both dates").click();
    await says(page, `Next early email: ${first}.`);
    await earlyBox(page).selectOption("1 week before");
    await says(page, TOO_LATE);
    await button(page, "Second date").click();
    await says(page, "Next early email: Friday, 5 February.");
  });

  test("keeps its choice while email is off, also after saving", async ({ page, person }) => {
    await person.has(birthday("Amma", 20, 1, { earlyDays: 7 }));
    await openEdit(page, "Amma");
    await expect(earlyBox(page)).toHaveValue("7");
    await emailSwitch(page).click();
    await expect(earlyBox(page)).toHaveCount(0);
    await emailSwitch(page).click();
    await expect(earlyBox(page)).toHaveValue("7");
    await emailSwitch(page).click();
    await update(page);
    await expect(card(page, "Amma")).toContainText("Email off");
    expect((await person.saved())[0]).toMatchObject({ emailMe: false, earlyDays: 7 });
    await openEdit(page, "Amma");
    await emailSwitch(page).click();
    await expect(earlyBox(page)).toHaveValue("7");
    await earlyBox(page).selectOption("Off");
    await update(page);
    await expect(card(page, "Amma")).toBeVisible();
    expect((await person.saved())[0]).toMatchObject({ emailMe: true, earlyDays: null });
  });

  test("is Off for a reminder saved before, which stays as it is", async ({ page, person }) => {
    await person.has(birthday("Amma", 20, 1), birthday("Odd", 20, 1, { earlyDays: 5 }));
    for (const label of ["Amma", "Odd"]) {
      await openEdit(page, label);
      await expect(earlyBox(page)).toHaveValue("");
    }
    const all = await person.saved();
    expect(all.find((r) => r.label === "Amma")).not.toHaveProperty("earlyDays");
  });
});

test("the email switch works from the keyboard and is easy to tap", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await openForm(page);
  await field(page, "Note to myself").focus();
  await page.keyboard.press("Tab");
  await expect(emailSwitch(page)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(emailSwitch(page)).not.toBeChecked();
  await page.keyboard.press("Enter");
  await expect(emailSwitch(page)).toBeChecked();
  const { width, height } = await emailSwitch(page).boundingBox();
  expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
});
