// ===========================================================================
// src/theme/colors.js
// The names of the app's colours. Their values, light and dark, are together at the
// top of src/index.css. Each name is one job, so that light and dark can differ: a
// filled button and a link are the same blue in light mode, but not in dark mode.
// ===========================================================================

export const COLORS = {
  // Backgrounds
  card: "var(--card)", // cards, form boxes, the menu, plain buttons
  panel: "var(--panel)", // under the heading of the chosen day
  signInPage: "var(--sign-in-page)", // fades from light blue in light mode
  todaySheet: "var(--today-sheet)", // the calendar sheet on the home page
  todaySheetEdge: "var(--today-sheet-edge)",
  todayCard: "var(--today-card)", // the example birthday on its lower edge
  todayCardEdge: "var(--today-card-edge)",

  // Text
  text: "var(--text)",
  textMuted: "var(--text-muted)",
  formLabel: "var(--form-label)",
  heading: "var(--heading)", // navy

  // Lines
  border: "var(--border)",
  borderSoft: "var(--border-soft)",
  borderForm: "var(--border-form)", // boxes and buttons

  // Blue
  primaryFill: "var(--primary-fill)", // filled buttons, a switch that is on
  primaryText: "var(--primary-text)", // text, lines and the loading ring
  link: "var(--link)",
  tint: "var(--tint)", // light blue
  tintText: "var(--tint-text)", // what is chosen in the menu and on the form
  navyTint: "var(--navy-tint)", // its text is `heading`

  onFill: "var(--on-fill)", // text on a filled button
  knob: "var(--knob)",
  switchOff: "var(--switch-off)",

  // Errors and deleting
  dangerText: "var(--danger-text)",
  dangerFill: "var(--danger-fill)",
  dangerPanel: "var(--danger-panel)",
  dangerPanelBorder: "var(--danger-panel-border)",
  dangerPanelText: "var(--danger-panel-text)",
  signInError: "var(--sign-in-error)",

  // Google's own colours for its button
  googleFill: "var(--google-fill)",
  googleBorder: "var(--google-border)",
  googleText: "var(--google-text)",

  shadow: "var(--shadow)",
  shadowSoft: "var(--shadow-soft)",
};

// Dates with a reminder, and "Coming up".
export const REMINDER = {
  bg: COLORS.tint,
  dot: "var(--reminder-dot)",
  text: "var(--reminder-text)", // on `bg`
  textOnPanel: "var(--reminder-text-on-panel)",
  line: "var(--reminder-line)", // see-through
};

// The chosen day, and the outline of today.
export const SELECTED = {
  bg: "var(--selected)",
  text: "var(--on-selected)", // text and dots on `bg`
  line: "var(--selected-line)", // see-through; around the panel of the chosen day
};
