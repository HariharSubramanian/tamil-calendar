// Loads the app's own saving and loading code in Node, connected to the local
// emulators. Only src/firebase/config.js is swapped; everything else is the real
// file.
import { registerHooks } from "node:module";
import { deleteApp } from "firebase/app";
import { GoogleAuthProvider, signInWithCredential, signOut } from "firebase/auth";
import { terminate } from "firebase/firestore";
import { requireEmulators } from "./onlyEmulators.js";

requireEmulators();

const APP = new URL("../../src/", import.meta.url).href;
const LIVE_CONFIG = `${APP}firebase/config.js`;
const TEST_CONFIG = new URL("./firebaseConfig.node.js", import.meta.url).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    const fromApp = context.parentURL?.startsWith(APP);
    // Vite adds ".js" to imports such as "./config"; Node doesn't.
    const missingEnding =
      fromApp && specifier.startsWith(".") && !/\.\w+$/.test(specifier);
    const found = nextResolve(
      missingEnding ? `${specifier}.js` : specifier,
      context,
    );
    return found.url === LIVE_CONFIG ? { ...found, url: TEST_CONFIG } : found;
  },
});

const { default: app, auth, db } = await import(LIVE_CONFIG);
if (!app.options.projectId.startsWith("demo-")) {
  throw new Error("The live Firebase settings were not swapped.");
}

export { auth, db };
export const reminders = await import("../../src/firebase/reminders.js");
export const profiles = await import("../../src/firebase/userProfile.js");
export const accounts = await import("../../src/firebase/deleteAccount.js");
export const { refreshOccurrences } = await import(
  "../../src/firebase/refreshOccurrences.js"
);

let count = 0;

// What Google would answer for this person.
export function googleCredential(id, name = "Meena") {
  const google = { sub: id, email: `${id}@example.com`, name, email_verified: true };
  return GoogleAuthProvider.credential(JSON.stringify(google));
}

// Signs in as somebody new, the way Google sign-in would.
export async function signInAsNewUser(name) {
  const id = `person-${Date.now()}-${++count}`;
  const { user } = await signInWithCredential(auth, googleCredential(id, name));
  return user;
}

export const signOutUser = () => signOut(auth);

export async function closeApp() {
  await terminate(db);
  await deleteApp(app);
}
