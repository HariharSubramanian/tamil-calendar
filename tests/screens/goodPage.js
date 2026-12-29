// Checks a whole page: nothing cut off, readable colours, and everything big enough
// to tap.
import { expect, expectToFit } from "./helpers.js";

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
  // The real colour behind something. Nothing is assumed: a page or a dialog without
  // its own background is a problem, because the browser would choose one.
  const behind = (e) => {
    if (!e) {
      problems.push("the page has no background of its own");
      return [255, 0, 255];
    }
    const style = getComputedStyle(e);
    // The sign-in page fades from light blue; that end is the harder one to read on.
    const fade = style.backgroundImage.match(/rgb\([^)]*\)/);
    const colour = read(fade ? fade[0] : style.backgroundColor);
    if (colour[3] === 1) return colour.slice(0, 3);
    if (e.tagName === "DIALOG") problems.push("the dialog has no background of its own");
    return over(colour, behind(e.parentElement));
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

    // Only a name on a laptop's date may be shortened; it is whole beside the month. A
    // box with several lines scrolls up and down, but never sideways.
    const style = getComputedStyle(e);
    if (
      style.display !== "inline" &&
      !e.classList.contains("day-name") &&
      !["INPUT", "SELECT"].includes(e.tagName) &&
      (e.scrollWidth > e.clientWidth + 1 || (style.overflowY !== "visible" && e.tagName !== "TEXTAREA" && e.scrollHeight > e.clientHeight + 1))
    ) problems.push(`cut off: ${name(e)}`);

    if (e.matches("a, button, input, select, textarea") && box.height < 43.99) {
      problems.push(`only ${box.height}px high: ${name(e)}`);
    }
    const back = behind(e);
    const hasText = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    if ((hasText || e.matches("input, select, textarea")) && !e.closest(":disabled")) {
      const ratio = contrast(style.color, back);
      if (ratio < 4.5) problems.push(`text contrast ${ratio.toFixed(2)}: ${name(e)}`);
    }
    if (e.matches("input, select, textarea")) {
      const edge = contrast(style.borderTopColor, behind(e.parentElement));
      if (edge < 3) problems.push(`border contrast ${edge.toFixed(2)}: ${name(e)}`);
      const hint = contrast(getComputedStyle(e, "::placeholder").color, back);
      if (e.placeholder && hint < 4.5) problems.push(`hint contrast ${hint.toFixed(2)}: ${name(e)}`);
      if (!e.labels.length) problems.push(`no label: ${name(e)}`);
    }
    // Google asks for a visible edge on its button.
    if (e.matches(".home-button")) {
      const edge = contrast(style.borderTopColor, behind(e.parentElement));
      if (edge < 3) problems.push(`border contrast ${edge.toFixed(2)}: ${name(e)}`);
    }
    // "Pick one" buttons and switches: the edge, and the switch and its knob.
    if (e.matches("[role=group] [aria-pressed], [role=switch]") && !e.disabled) {
      const edge = contrast(style.borderTopColor, behind(e.parentElement));
      if (edge < 3) problems.push(`border contrast ${edge.toFixed(2)}: ${name(e)}`);
    }
    if (e.matches("[role=switch]") && !e.disabled) {
      const knob = e.querySelector("span > span > span:empty");
      const track = knob.parentElement;
      for (const [part, colour, on] of [
        ["switch", getComputedStyle(track).backgroundColor, back],
        ["knob", getComputedStyle(knob).backgroundColor, behind(track)],
      ]) {
        const ratio = contrast(colour, on);
        if (ratio < 3) problems.push(`${part} contrast ${ratio.toFixed(2)}: ${name(e)}`);
      }
    }
  }
  return problems;
}

export async function expectGoodPage(page) {
  await expectToFit(page);
  expect(await page.evaluate(findProblems)).toEqual([]);
}
