import { button, expect, expectToFit, test } from "./helpers.js";

const link = (page, name) => page.getByRole("link", { name });

async function expectPrivacyPage(page) {
  await expect(page).toHaveURL("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your privacy");
  for (const part of ["What we save", "Emails", "Who can see it", "Deleting"]) {
    await expect(page.getByText(part, { exact: true })).toBeVisible();
  }
  const tamil = page.locator('[lang="ta"]');
  await expect(tamil.getByRole("heading")).toHaveText("உங்கள் தனியுரிமை");
  await expect(tamil.locator("p")).toHaveCount(4);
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
