// The live website must contain nothing from the tests. Builds it the way
// `npm run build` does, and the test version too, to prove the search works.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { DEMO_PROJECT } from "../support/demoProject.js";
import { FAKE_MASTER } from "../support/wishKeys.js";
import { APP_PORT } from "../try/person.js";

const TEST_ONLY = [
  DEMO_PROJECT,
  "signInForTest",
  "googleAnswer",
  "not-a-real-key",
  "127.0.0.1", // both emulators
];
const TRY_ONLY = ["sample-user"]; // of "npm run try"
// And where its stand-in for getMyKey answers.
const STAND_IN = new RegExp(`127\\.0\\.0\\.1["'\`],\\s*${APP_PORT}\\b`);

const SWAPPED = [
  "/src/firebase/config.js",
  "/src/firebase/confirmWithGoogle.js",
];

let folder;

async function buildWith(configFile) {
  const files = new Set(); // every source file that went into the build
  const outDir = join(folder, configFile.replace(/\W/g, "-"));
  await build({
    configFile,
    logLevel: "error",
    build: { outDir, emptyOutDir: true },
    plugins: [
      {
        name: "list-files",
        moduleParsed: ({ id }) => void files.add(id.replaceAll("\\", "/")),
      },
    ],
  });
  const names = await readdir(outDir, { recursive: true });
  const text = await Promise.all(
    names
      .filter((name) => /\.(js|html|css|json)$/.test(name))
      .map((name) => readFile(join(outDir, name), "utf8")),
  );
  return { code: text.join("\n"), files: [...files] };
}

describe("the live build", () => {
  before(async () => {
    folder = await mkdtemp(join(tmpdir(), "ninaivootal-build-"));
  });
  after(() => rm(folder, { recursive: true, force: true }));

  test("has no emulator address, demo project, test sign-in or test file", async () => {
    const { code, files } = await buildWith("vite.config.js");
    for (const text of [...TEST_ONLY, ...TRY_ONLY]) {
      assert.ok(!code.includes(text), text);
    }
    assert.deepEqual(files.filter((file) => file.includes("/tests/")), []);
    // The wish key comes only from the real function.
    assert.doesNotMatch(code, STAND_IN);
    assert.ok(!code.includes(FAKE_MASTER));
    assert.ok(!code.includes("WISH_MASTER_KEY"));
    assert.ok(code.includes("getMyKey") && code.includes("asia-south1"));
    assert.ok(!files.some((file) => file.includes("/functions/wish")));
    for (const file of SWAPPED) assert.ok(files.some((f) => f.endsWith(file)));
  });

  test("the same search finds all of them in the build of npm run try", async () => {
    const { code, files } = await buildWith("tests/try/vite.config.js");
    for (const text of [...TEST_ONLY, ...TRY_ONLY]) {
      assert.ok(code.includes(text), text);
    }
    assert.match(code, STAND_IN);
    assert.ok(files.some((file) => file.includes("/tests/try/")));
    for (const file of SWAPPED) assert.ok(!files.some((f) => f.endsWith(file)));
  });

  test("the same search finds all of them in the test build", async () => {
    const { code, files } = await buildWith("tests/screens/vite.config.js");
    for (const text of TEST_ONLY) assert.ok(code.includes(text), text);
    assert.ok(files.some((file) => file.includes("/tests/screens/")));
    for (const file of SWAPPED) assert.ok(!files.some((f) => f.endsWith(file)));
  });
});
