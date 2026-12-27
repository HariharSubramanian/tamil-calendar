// How long browsers keep each file (firebase.json). Pages must be checked for a
// newer version every time; the files in /assets/ never change, because a new
// version gets a new name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { matchesGlob } from "node:path/posix";

const { hosting } = JSON.parse(await readFile("firebase.json", "utf8"));

const matches = (path, source) =>
  source.startsWith("!")
    ? !matchesGlob(path, source.slice(1))
    : matchesGlob(path, source);
const cacheRules = (path) =>
  hosting.headers
    .filter(({ source }) => matches(path, source))
    .flatMap(({ headers }) => headers)
    .filter(({ key }) => key === "Cache-Control")
    .map(({ value }) => value);

test("every page is checked for a new version", () => {
  const pages = ["/", "/index.html", "/calendar", "/reminders/list"];
  for (const page of [...pages, "/reminders/add", "/settings", "/privacy"]) {
    assert.deepEqual(cacheRules(page), ["no-cache"], page);
  }
});

test("files in /assets/ are kept for a year", () => {
  for (const file of ["/assets/index-abc123.js", "/assets/index-abc123.css"]) {
    assert.deepEqual(
      cacheRules(file),
      ["public, max-age=31536000, immutable"],
      file,
    );
  }
});
