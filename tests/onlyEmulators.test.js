// The safety check that keeps tests away from real data. Run with: npm test
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import process from "node:process";
import { DEMO_PROJECT } from "./support/demoProject.js";
import { problemWith, requireEmulators } from "./support/onlyEmulators.js";

const safe = {
  GCLOUD_PROJECT: DEMO_PROJECT,
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
};

describe("tests only run against local emulators", () => {
  test("a demo project on this computer is allowed", () => {
    assert.equal(problemWith(safe), "");
  });

  test("the live project is refused", () => {
    const env = { ...safe, GCLOUD_PROJECT: "tamil-calendar-b4044" };
    assert.match(problemWith(env), /must start with "demo-"/);
  });

  test("a missing or outside emulator address is refused", () => {
    for (const name of ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"]) {
      for (const address of [undefined, "", "firestore.googleapis.com:443"]) {
        assert.match(problemWith({ ...safe, [name]: address }), new RegExp(name));
      }
    }
  });

  test("without emulators the run stops", (t) => {
    if (problemWith(process.env) === "") return t.skip("emulators are running");
    assert.throws(requireEmulators, /npm run test:integration/);
  });
});
