// ===========================================================================
// src/utils/monthEffects.js
// The effects when the calendar changes month: their names, for Settings, and how
// each one moves. src/hooks/useMonthEffect.js runs them.
//
// `away` is how the old month leaves for the next one, on top of the new month.
// `under` is how the new month arrives below it. The previous month is the reverse.
// ===========================================================================

import { deviceChoice } from "./deviceChoice";

const sameBothWays = (easing) => ({ next: easing, previous: easing });

export const MONTH_EFFECTS = {
  card: {
    name: "Card stack",
    duration: 360,
    easing: sameBothWays("cubic-bezier(.35,.15,.2,1)"),
    origin: "100% 0",
    away: [
      { transform: "none" },
      { transform: "translateX(-106%) rotate(-1.5deg)" },
    ],
    under: [
      { transform: "translateX(8%)", opacity: 0.8 },
      { transform: "none", opacity: 1 },
    ],
  },
  book: {
    name: "Book page",
    duration: 420,
    easing: {
      next: "cubic-bezier(.45,0,.8,.6)",
      previous: "cubic-bezier(.2,.4,.4,1)",
    },
    origin: "0 50%",
    folds: true,
    away: [{ transform: "rotateY(0deg)" }, { transform: "rotateY(95deg)" }],
  },
  wall: {
    name: "Wall calendar",
    duration: 380,
    easing: {
      next: "cubic-bezier(.4,0,.8,.7)",
      previous: "cubic-bezier(.2,.3,.4,1)",
    },
    origin: "50% 0",
    folds: true,
    away: [{ transform: "rotateX(0deg)" }, { transform: "rotateX(-90deg)" }],
  },
  tear: {
    name: "Tear-off sheet",
    duration: 400,
    easing: sameBothWays("cubic-bezier(.4,0,.6,1)"),
    origin: "0 0",
    away: [
      { transform: "none", offset: 0 },
      { transform: "translate(-1%,1%) rotate(3deg)", offset: 0.25 },
      { transform: "translate(-112%,38%) rotate(-9deg)", offset: 1 },
    ],
  },
  none: { name: "No effect" },
};

export const monthEffect = deviceChoice(
  "ninaivootal-month-effect",
  Object.keys(MONTH_EFFECTS),
  "card",
);
