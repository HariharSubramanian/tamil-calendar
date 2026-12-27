// Stands in for src/firebase/config.js in the test build only. It connects to
// the local emulators and lets a test sign in without the Google window. The
// live build never contains it: tests/integration/liveBuild.test.js checks.
import { initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  connectAuthEmulator,
  getAuth,
  signInWithCredential,
} from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import {
  AUTH_PORT,
  DEMO_PROJECT,
  FIRESTORE_PORT,
} from "../support/demoProject.js";

const app = initializeApp({
  apiKey: "not-a-real-key",
  authDomain: "localhost",
  projectId: DEMO_PROJECT,
});
export const auth = getAuth(app);
connectAuthEmulator(auth, `http://127.0.0.1:${AUTH_PORT}`, {
  disableWarnings: true,
});
export const db = getFirestore(app);
connectFirestoreEmulator(db, "127.0.0.1", FIRESTORE_PORT);
export const messaging = null;
export default app;

window.signInForTest = async (google) => {
  const credential = GoogleAuthProvider.credential(JSON.stringify(google));
  return (await signInWithCredential(auth, credential)).user.uid;
};
