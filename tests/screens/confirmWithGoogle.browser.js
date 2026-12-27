// Stands in for src/firebase/confirmWithGoogle.js in the test build only. The test
// decides what the Google window would answer, in window.googleAnswer: a person,
// or { error } such as "auth/popup-closed-by-user".
import { GoogleAuthProvider, reauthenticateWithCredential } from "firebase/auth";

export async function confirmWithGoogle(user) {
  // A browser opens the window only straight from a tap.
  if (window.event?.type !== "click") throw new Error("Not called from the tap.");
  const { error, ...google } = window.googleAnswer;
  if (error) throw Object.assign(new Error(error), { code: error });
  const credential = GoogleAuthProvider.credential(JSON.stringify(google));
  return reauthenticateWithCredential(user, credential);
}
