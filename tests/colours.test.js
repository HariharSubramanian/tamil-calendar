// Every colour is in one place, the top of src/index.css, so that dark mode can't miss
// one. Allowed elsewhere: Google's own "G", and the dark layer behind the delete dialog.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const read = async (file) => (await readFile(file, "utf8")).replaceAll("\r\n", "\n");
const css = await read("src/index.css");
const block = (selector) => {
  const start = css.indexOf(`\n${selector} {`);
  assert.ok(start >= 0, selector);
  return css.slice(start, css.indexOf("\n}", start) + 2);
};
const names = (text) => new Set([...text.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]));

const light = block(":root");
const dark = block(':root[data-mode="dark"]');

const COLOUR = new RegExp(
  [
    "#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\\b",
    "\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\\(",
    "[\"'\\s:](?:white|black|red|green|blue|gr[ae]y|navy|orange|yellow|silver)[\"';]",
    "\\b(?:bg|text|border|fill|stroke|backdrop)[:-](?:bg-)?(?:white|black|[a-z]+-\\d{2,3})\\b",
  ].join("|"),
  "gi",
);

test("no colour is written directly in src", async () => {
  const found = [];
  for (const file of await readdir("src", { recursive: true })) {
    if (!/\.(jsx?|css)$/.test(file)) continue;
    let text = await read(`src/${file}`);
    if (file === "index.css") text = text.replace(light, "").replace(dark, "");
    text = text.replace(/\/\*[\s\S]*?\*\/|\/\/ .*$/gm, ""); // comments
    if (file.endsWith("LoginPage.jsx")) {
      const g = /function GoogleG\(\) \{[\s\S]*?\n\}\n/;
      assert.match(text, g);
      text = text.replace(g, "");
    }
    if (file.endsWith("AccountSection.jsx")) {
      assert.ok(text.includes('"backdrop:bg-black/50"'));
      text = text.replace('"backdrop:bg-black/50"', "");
    }
    for (const match of text.matchAll(COLOUR)) found.push(`${file}: ${match[0]}`);
  }
  assert.deepEqual(found, []);
});

test("every colour name has a value, and every value is used", async () => {
  const js = await read("src/theme/colors.js");
  const used = new Set(
    [...(js + css).matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]),
  );
  assert.deepEqual([...used].filter((name) => !names(light).has(name)), []);
  assert.deepEqual([...names(light)].filter((name) => !used.has(name)), []);
  assert.deepEqual([...names(dark)].filter((name) => !names(light).has(name)), []);
});

test("the calendar and the styles ask the same question about the width", async () => {
  const hook = await read("src/hooks/useIsLaptop.js");
  const [, question] = hook.match(/matchMedia\("(.+?)"\)/);
  const asked = [...css.matchAll(/@media ([^{]+) \{/g)].map((m) => m[1]);
  assert.deepEqual(asked, [
    "(width < 310px)", // hides the picture in the Today button
    // Sizes on the home page only:
    "(width < 390px)",
    "(width <= 380px)",
    "(width <= 340px)",
    "(width < 900px) and (height <= 700px)", // short phones
    "(600px <= width < 900px) and (height >= 800px)", // upright tablets
    question,
    "(900px <= width < 1100px)", // small laptops, the home page only
  ]);
});
