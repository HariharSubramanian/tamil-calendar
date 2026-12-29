// ===========================================================================
// functions/brevo.js
// Talks to Brevo, the company that delivers the emails.
//
// connectToBrevo() gets a new pass for one run, and gives { brevo }, or { status }
// when Brevo gave no pass. The pass lasts about an hour, longer than a run can take, so
// it is never saved.
//
// brevo(method, path, body) -> { status, body }. It throws when there was no answer,
// and then nobody knows whether Brevo did what was asked.
//
// Never log an error from here: its text can contain the pass or an address.
// ===========================================================================

const BREVO = "https://api.brevo.com";
const TIME_LIMIT_MS = 15_000;
const SCOPE = "transactional.email:read transactional.email:write"; // only our own emails
const LOCAL = /^http:\/\/127\.0\.0\.1:\d+$/;
const PASS = /^[\x21-\x7e]+$/; // anything else would only fail later, in a header

const inEmulator = (env) =>
  env.FUNCTIONS_EMULATOR === "true" ||
  Boolean(env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST) ||
  Boolean(env.GCLOUD_PROJECT?.startsWith("demo-"));

// The real Brevo, or in an emulator only a fake one on this computer. The deployed
// function never looks at FAKE_BREVO, so the secret can't be sent anywhere else.
function brevoAddress(env) {
  if (!inEmulator(env)) return BREVO;
  if (LOCAL.test(env.FAKE_BREVO ?? "")) return env.FAKE_BREVO;
  throw new Error("An emulator must not use the real Brevo.");
}

async function ask(url, options) {
  const response = await fetch(url, {
    ...options,
    redirect: "error", // the secret and the pass go to Brevo and nowhere else
    signal: AbortSignal.timeout(TIME_LIMIT_MS), // also for reading the answer
  });
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Some answers are empty. The status is what matters.
  }
  return { status: response.status, body };
}

async function connectToBrevo(clientId, clientSecret, env = process.env) {
  const address = brevoAddress(env);
  let answer;
  try {
    answer = await ask(`${address}/realms/partner/oauth/token`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
        scope: SCOPE,
      }),
    });
  } catch {
    return { status: "no answer" };
  }
  const pass = answer.body?.access_token;
  if (answer.status !== 200 || typeof pass !== "string" || !PASS.test(pass)) {
    return { status: answer.status };
  }

  const brevo = (method, path, body) =>
    ask(`${address}/v3${path}`, {
      method,
      headers: {
        authorization: `Bearer ${pass}`,
        accept: "application/json",
        ...(body && { "content-type": "application/json" }),
      },
      body: body && JSON.stringify(body),
    });
  return { brevo };
}

module.exports = { brevoAddress, connectToBrevo };
