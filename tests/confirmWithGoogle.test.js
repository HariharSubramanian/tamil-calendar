// The Google window for deleting an account. The screen tests replace this file,
// so its own few lines are checked here, with a stand-in for firebase/auth.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const standIn = `
  export class GoogleAuthProvider {
    setCustomParameters(p) { this.parameters = p; }
  }
  export const calls = [];
  export async function reauthenticateWithPopup(user, provider) {
    calls.push({ user, parameters: provider.parameters });
    return "confirmed";
  }`;
const url = `data:text/javascript,${encodeURIComponent(standIn)}`;

registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "firebase/auth" ? { url, shortCircuit: true } : next(specifier, context),
});

test("the window opens at once, for the account being deleted", async () => {
  const { calls } = await import("firebase/auth");
  const { confirmWithGoogle } = await import("../src/firebase/confirmWithGoogle.js");
  const user = { email: "meena@example.com" };
  const answer = confirmWithGoogle(user);
  assert.deepEqual(calls, [{ user, parameters: { login_hint: user.email } }]);
  assert.equal(await answer, "confirmed");
});
