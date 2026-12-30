// Added to the page by tests/try/vite.config.js: signs the sample user in, unless
// somebody already is. After "Sign out", opening the page again signs in again. The app
// also asks this computer for the wish key: see vite.config.js.
import { connectFunctionsEmulator, getFunctions } from "firebase/functions";
import app, { auth } from "../screens/firebaseConfig.browser.js";
import { APP_PORT, SAMPLE_PERSON } from "./person.js";

connectFunctionsEmulator(getFunctions(app, "asia-south1"), "127.0.0.1", APP_PORT);

await auth.authStateReady();
if (!auth.currentUser) await window.signInForTest(SAMPLE_PERSON);
