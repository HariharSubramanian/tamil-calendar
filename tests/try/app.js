// The app for "npm run try": the build that the screen tests use, with sample
// reminders, already signed in. tests/try/start.js starts the emulators around it.
import process from "node:process";
import { build, preview } from "vite";
import { requireEmulators } from "../support/onlyEmulators.js";

requireEmulators();
const { sampleReminders } = await import("./sample.js");
const { SAMPLE_PERSON } = await import("./person.js");
const { signInSample, writeDocument } = await import("../support/emulators.js");

const configFile = "tests/try/vite.config.js";
await build({ configFile, logLevel: "error" });

const uid = await signInSample(SAMPLE_PERSON);
for (const [i, reminder] of sampleReminders(new Date()).entries()) {
  await writeDocument(`users/${uid}/reminders/sample${i}`, {
    ...reminder,
    createdAt: new Date(Date.now() - i * 1000),
  });
}

const server = await preview({ configFile, logLevel: "error" });
const { port } = server.config.preview;
console.log(`
  Ninaivootal is ready: http://127.0.0.1:${port}
  It has sample reminders, and nothing here reaches the live app.
  Press Ctrl+C to stop.
`);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));
