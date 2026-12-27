// Stands in for src/firebase/config.js when the app's own code runs in Node.
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";
import { AUTH_PORT, DEMO_PROJECT, FIRESTORE_PORT } from "./demoProject.js";

const app = initializeApp({ apiKey: "not-a-real-key", projectId: DEMO_PROJECT });
export const auth = getAuth(app);
connectAuthEmulator(auth, `http://127.0.0.1:${AUTH_PORT}`, {
  disableWarnings: true,
});
export const db = getFirestore(app);
connectFirestoreEmulator(db, "127.0.0.1", FIRESTORE_PORT);
export const messaging = null;
export default app;
