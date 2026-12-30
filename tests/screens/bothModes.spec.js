// Every screen, light and dark, at six widths: nothing cut off, readable colours, and
// everything big enough to tap.
import { expect, test } from "./helpers.js";
import { SCREENS } from "./everyScreen.js";
import { expectGoodPage } from "./goodPage.js";

const SIZES = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 900, height: 700 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];
const PAGE = { light: "rgb(255, 255, 255)", dark: "rgb(16, 23, 31)" };

for (const mode of ["light", "dark"]) {
  test.describe(`in ${mode} mode`, () => {
    test.use({ colorScheme: mode });

    for (const { name, has, open } of SCREENS) {
      const check = async (page, keys) => {
        await open(page, keys);
        await expect(page.locator("body")).toHaveCSS("background-color", PAGE[mode]);
        for (const size of SIZES) {
          await page.setViewportSize(size);
          await test.step(`${size.width}px`, () => expectGoodPage(page));
        }
      };
      if (has) {
        test(`${name} is easy to read and tap`, async ({ page, person, keys }) => {
          await person.has(...(typeof has === "function" ? await has(person) : has));
          await check(page, keys);
        });
      } else {
        test(`${name} is easy to read and tap`, async ({ page }) => check(page));
      }
    }
  });
}
