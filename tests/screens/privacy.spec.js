import { button, expect, expectToFit, test } from "./helpers.js";

const link = (page, name) => page.getByRole("link", { name });

async function expectPrivacyPage(page) {
  await expect(page).toHaveURL("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your privacy");
  const parts = ["What we save", "Emails", "Wishes", "Who can see it", "Deleting", "Contact"];
  await expect(page.locator('p:not([lang="ta"] p) > strong')).toHaveText(parts);
  for (const part of parts) {
    await expect(page.getByText(part, { exact: true })).toBeVisible();
  }
  const tamil = page.locator('[lang="ta"]');
  await expect(tamil.getByRole("heading")).toHaveText("உங்கள் தனியுரிமை");
  await expect(tamil.locator("p")).toHaveCount(6);
  await expect(tamil.locator("strong").nth(2)).toHaveText("வாழ்த்துகள்");
  await expect(tamil.locator("strong").last()).toHaveText("தொடர்புக்கு");
  await expect(page.getByText(/and a record of which emails were sent\.$/)).toBeVisible();
  await expect(tamil.getByText(/என்ற பதிவையும் வைத்திருப்போம்\.$/)).toBeVisible();
  await expect(
    page.getByText(/name, its date, .+ the age if you saved the year, and your note to yourself\. They come on the day, and earlier if you choose\. .+ keeps its own record of them\./),
  ).toBeVisible();
  await expect(tamil.getByText(/சேமித்திருந்தால் வயது, .+ முன்கூட்டியும் வரும்\. .+ அதன் பதிவையும்/)).toBeVisible();
  await expect(tamil.getByText(/உங்களுக்காக நீங்கள் எழுதிய குறிப்பு/)).toBeVisible();
  await expect(
    page.getByText(/WhatsApp or SMS\. When you open WhatsApp from here, it receives the wish and any number, even before you press Send\. Turn/),
  ).toBeVisible();
  await expect(
    tamil.getByText(/அனுப்புவீர்கள்\. இங்கிருந்து WhatsApp-ஐத் திறந்தவுடன், .+ WhatsApp-க்குச் செல்லும்\. வாழ்த்தை/),
  ).toBeVisible();
  const address = "ninaivootal.tamilcalender@gmail.com"; // spelled like this on purpose
  await expect(link(page, address)).toHaveCount(2);
  for (const one of await link(page, address).all()) {
    await expect(one).toHaveAttribute("href", `mailto:${address}`);
  }
  await expect(tamil.getByText(/பிறந்தநாளா, திருமண நாளா/)).toBeVisible();
  await expectToFit(page);
}

test("the privacy page opens without signing in, and leads back", async ({ page }) => {
  await page.goto("/");
  await link(page, /Your privacy/).click();
  await expectPrivacyPage(page);
  await link(page, /Back/).click();
  await expect(button(page, "Sign in with Google")).toBeVisible();
  await page.goto("/privacy"); // straight from an address
  await expectPrivacyPage(page);
});

test("the privacy page opens from Settings, and leads back", async ({ page, person }) => {
  expect(person.uid).toBeTruthy();
  await page.goto("/settings");
  await link(page, "Your privacy").click();
  await expectPrivacyPage(page);
  await link(page, /Back/).click();
  await expect(page).toHaveURL("/settings");
});

test("the privacy page fits on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/privacy");
  await expectPrivacyPage(page);
});
