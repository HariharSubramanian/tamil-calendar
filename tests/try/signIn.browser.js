// Added to the page by tests/try/vite.config.js: signs the sample user in, unless
// somebody already is. After "Sign out", opening the page again signs in again.
import { auth } from "../screens/firebaseConfig.browser.js";
import { SAMPLE_PERSON } from "./person.js";

await auth.authStateReady();
if (!auth.currentUser) await window.signInForTest(SAMPLE_PERSON);
