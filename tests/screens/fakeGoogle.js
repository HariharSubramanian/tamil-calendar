// Stands in for Google's script and its window, so that the "Sign in with Google" button
// runs the real Firebase code, which gives the real errors. The app is not changed.
import { button, expect } from "./helpers.js";

// Google's script: Firebase uses it to talk to its own hidden page.
const SCRIPT = `
  const hidden = {
    restyle: async () => {},
    ping: async (done) => done(),
    register: (name, listener) => { window.googleSays = listener; },
    send: (name, message, answer) => {
      try { answer([{ webStorageSupport: true }]); } catch { /* Firebase always throws here */ }
    },
  };
  window.gapi = {
    load: (name, { callback }) => callback(),
    iframes: {
      CROSS_ORIGIN_IFRAMES_FILTER: {},
      getContext: () => ({ open: (options, opened) => opened(hidden) }),
    },
  };
  window[new URL(document.currentScript.src).searchParams.get("onload")]();
`;

// Call before opening the page.
export async function replaceGoogle(page) {
  await page
    .context()
    .route("https://apis.google.com/js/api.js*", (route) =>
      route.fulfill({ contentType: "text/javascript", body: SCRIPT }),
    );
  await page.addInitScript(() => {
    window.googleWindows = [];
    window.blockGoogle = false;
    window.open = (url) => {
      if (window.blockGoogle) return null;
      const opened = { url, closed: false, ended: false, focus() {} };
      opened.close = () => (opened.ended = true); // Firebase has finished with it
      window.googleWindows.push(opened);
      return opened;
    };
  });
}

export const block = (page, on) =>
  page.evaluate((value) => (window.blockGoogle = value), on);

// Presses the button and waits for the Google window. Gives its number.
export async function openGoogle(page) {
  const count = () => page.evaluate(() => window.googleWindows.length);
  const before = await count();
  await button(page, "Sign in with Google").click();
  await expect.poll(count).toBe(before + 1);
  return before;
}

// What happens in the newest window: `answer` is { error } or a person.
export const answerGoogle = (page, answer) =>
  page.evaluate(({ error, ...google }) => {
    const { url } = window.googleWindows.at(-1);
    const response = new URL("http://localhost/");
    response.searchParams.set("providerId", "google.com");
    response.searchParams.set("id_token", JSON.stringify(google));
    window.googleSays({
      authEvent: {
        type: "signInViaPopup",
        eventId: new URL(url).searchParams.get("eventId"),
        sessionId: "session",
        ...(error ? { error: { code: error } } : { urlResponse: response.href }),
      },
    });
  }, answer);

export const closeGoogle = (page) =>
  page.evaluate(() => (window.googleWindows.at(-1).closed = true));

// Firebase has given its answer to the app for this window.
export const expectEnded = (page, number) =>
  expect
    .poll(() => page.evaluate((n) => window.googleWindows[n].ended, number))
    .toBe(true);
