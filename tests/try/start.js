// npm run try: starts the emulators, and tests/try/app.js inside them. Runs until
// Ctrl+C, and then makes sure that no emulator is left running: on Windows the
// Firestore emulator, a Java program, can outlive the program that started it.
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:net";
import process from "node:process";
import {
  AUTH_PORT,
  DEMO_PROJECT,
  FIRESTORE_PORT,
} from "../support/demoProject.js";

const APP_PORT = 4173; // in tests/screens/vite.config.js
const PORTS = [AUTH_PORT, FIRESTORE_PORT, APP_PORT];
const WAIT_MS = 15_000; // for the emulators to stop by themselves
const isWindows = process.platform === "win32";

const isFree = (port) =>
  new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
  });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function busyPorts() {
  const free = await Promise.all(PORTS.map(isFree));
  return PORTS.filter((_, i) => !free[i]);
}

// The programs that listen on a port. All of them were free at the start, so
// whatever is there now was started here.
function programsOn(port) {
  if (!isWindows) {
    try {
      return execFileSync("lsof", ["-t", `-iTCP:${port}`, "-sTCP:LISTEN"], { encoding: "utf8" })
        .split(/\s+/)
        .filter(Boolean);
    } catch {
      return []; // lsof fails when it finds nothing
    }
  }
  return execFileSync("netstat", ["-ano", "-p", "TCP"], { encoding: "utf8" })
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter(([, address, , , pid]) => pid && pid !== "0" && address.endsWith(`:${port}`))
    // Listening: the other end is nobody. The word for it depends on the language.
    .filter(([, , other]) => other === "0.0.0.0:0")
    .map((parts) => parts[4]);
}

function stop(pid) {
  try {
    if (isWindows) execFileSync("taskkill", ["/PID", pid, "/T", "/F"], { stdio: "ignore" });
    else process.kill(Number(pid), "SIGKILL");
  } catch {
    // It has just stopped by itself.
  }
}

const busy = await busyPorts();
if (busy.length > 0) {
  console.error(
    `Something is already running on port ${busy.join(", ")}. Is "npm run try" or a test still open in another window?`,
  );
  process.exit(1);
}

// One line for the shell, which on Windows is needed to start npm. Without a keyboard,
// or Windows would ask "Terminate batch job (Y/N)?" and wait for the answer.
const emulators = spawn(
  `npm run emulators -- "node tests/try/app.js"`,
  { shell: true, stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, GCLOUD_PROJECT: DEMO_PROJECT } },
);
const ended = new Promise((resolve) => emulators.once("exit", resolve));

// Ctrl+C reaches the emulators too, so they stop by themselves. This only waits.
let stopping = false;
const pressed = new Promise((resolve) => {
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) {
    if (signal === "SIGBREAK" && !isWindows) continue;
    process.on(signal, () => {
      if (!stopping) console.log("\nStopping…");
      stopping = true;
      resolve();
    });
  }
});

const code = await Promise.race([ended, pressed]);
await Promise.race([ended, wait(WAIT_MS)]);
for (let tries = 0; tries < 20 && (await busyPorts()).length > 0; tries++) {
  if (tries >= 4) for (const pid of PORTS.flatMap(programsOn)) stop(pid);
  await wait(500);
}
const left = await busyPorts();
if (left.length > 0) console.error(`Still running on port ${left.join(", ")}.`);
else console.log("Everything has stopped.");
process.exit(left.length > 0 || (!stopping && code) ? 1 : 0);
