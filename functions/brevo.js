// ===========================================================================
// functions/brevo.js
// Talks to Brevo, the company that delivers the emails.
//
// brevo(method, path, body) -> { status, body }. It throws when there was no answer,
// and then nobody knows whether Brevo did what was asked.
//
// Never log an error from here: its text can contain the key or an address.
// ===========================================================================

const BREVO = "https://api.brevo.com/v3";
const TIME_LIMIT_MS = 15_000;
const LOCAL = /^http:\/\/127\.0\.0\.1:\d+$/;

const inEmulator = (env) =>
  env.FUNCTIONS_EMULATOR === "true" ||
  Boolean(env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST) ||
  Boolean(env.GCLOUD_PROJECT?.startsWith("demo-"));

// The real Brevo, or in an emulator only a fake one on this computer. The deployed
// function never looks at FAKE_BREVO, so the key can't be sent anywhere else.
function brevoAddress(env) {
  if (!inEmulator(env)) return BREVO;
  if (LOCAL.test(env.FAKE_BREVO ?? "")) return env.FAKE_BREVO;
  throw new Error("An emulator must not use the real Brevo.");
}

function connectToBrevo(key, env = process.env) {
  const address = brevoAddress(env);
  return async function brevo(method, path, body) {
    const response = await fetch(address + path, {
      method,
      headers: {
        "api-key": key,
        accept: "application/json",
        ...(body && { "content-type": "application/json" }),
      },
      body: body && JSON.stringify(body),
      redirect: "error", // the key goes to Brevo and nowhere else
      signal: AbortSignal.timeout(TIME_LIMIT_MS), // also for reading the answer
    });
    const text = await response.text();
    let answer = null;
    try {
      answer = JSON.parse(text);
    } catch {
      // Some answers are empty. The status is what matters.
    }
    return { status: response.status, body: answer };
  };
}

module.exports = { brevoAddress, connectToBrevo };
