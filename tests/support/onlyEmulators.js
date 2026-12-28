// Stops a test run that could reach real Firebase data. Every integration and
// screen test, and "npm run try", loads this first.
import process from "node:process";

const LOCAL = /^(127\.0\.0\.1|localhost|\[::1\]):\d+$/;

export function problemWith(env) {
  if (!env.GCLOUD_PROJECT?.startsWith("demo-")) {
    return `The project must start with "demo-", not "${env.GCLOUD_PROJECT}".`;
  }
  for (const name of ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"]) {
    if (!LOCAL.test(env[name] ?? "")) {
      return `${name} must be on this computer, not "${env[name]}".`;
    }
  }
  return "";
}

export function requireEmulators() {
  const problem = problemWith(process.env);
  if (problem) {
    throw new Error(
      `${problem} Use npm run test:integration, test:screens, test:all or try.`,
    );
  }
}
