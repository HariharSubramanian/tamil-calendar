// ===========================================================================
// src/theme/appearance.js
// Automatic, Light or Dark. The script in index.html decides and shows the mode
// before the first paint; this asks it again when the choice or the device changes.
// ===========================================================================

import { deviceChoice } from "../utils/deviceChoice";

// The key and the values are also in index.html.
export const appearance = deviceChoice(
  "ninaivootal-appearance",
  ["automatic", "light", "dark"],
  "automatic",
);

const show = () => window.showAppearance(appearance.get());
appearance.subscribe(show);
window
  .matchMedia("(prefers-color-scheme: dark)")
  .addEventListener("change", show);
