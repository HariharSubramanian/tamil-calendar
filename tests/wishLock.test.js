// The keys and the lock of hidden wishes, and the setting that says whose are hidden.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import process from "node:process";
import * as website from "../src/utils/wishLock.js";
import { hasWish, isSameWish, wishToOpen } from "../src/utils/savedWish.js";
import { FAKE_MASTER, OTHER_MASTER, checkCode, keyOf } from "./support/wishKeys.js";

const require = createRequire(import.meta.url);
const functions = require("../functions/wishLock.js");
const { readMaster } = require("../functions/wishKeys.js");
const { readHideFor } = require("../functions/hideFor.js");

const UID = "MeenaMeenaMeenaMeenaMeena001";
const ID = "r1";
const PHONE = "+447700900123";
const WISHES = {
  Tamil: { by: "whatsapp", phone: null, text: "இனிய பிறந்தநாள் வாழ்த்துகள்!" },
  emoji: { by: "sms", phone: PHONE, text: "🎂👨‍👩‍👧‍👦 💐" },
  "several lines": { by: "whatsapp", phone: PHONE, text: "One\n\"two\" \\ & <b>\r\n\tthree" },
  "very long": { by: "sms", phone: PHONE, text: "நீ🎂".repeat(20_000) },
  empty: { by: "whatsapp", phone: null, text: "" },
};

describe("the lock", () => {
  for (const [name, wish] of Object.entries(WISHES)) {
    test(`${name}: what one side locks, both open`, async () => {
      for (const from of [website, functions]) {
        const hidden = await from.hideWish(await from.readKey(keyOf(UID)), UID, ID, wish);
        assert.deepEqual(Object.keys(hidden), ["v", "iv", "data"]);
        for (const to of [website, functions]) {
          const opened = await to.openWish(await to.readKey(keyOf(UID)), UID, ID, hidden);
          assert.deepEqual(opened, wish);
        }
      }
    });
  }

  test("nothing of the wish can be read, and the same wish looks different each time", async () => {
    const key = await website.readKey(keyOf(UID));
    const wish = { by: "sms", phone: PHONE, text: "Happy birthday" };
    const [a, b] = [await website.hideWish(key, UID, ID, wish), await website.hideWish(key, UID, ID, wish)];
    assert.notEqual(a.iv, b.iv);
    assert.notEqual(a.data, b.data);
    for (const { data } of [a, b]) {
      assert.doesNotMatch(data + Buffer.from(data, "base64").toString("latin1"), /Happy|7700|sms/);
    }
  });

  test("another user, reminder or master key, or a changed value, is refused", async () => {
    for (const side of [website, functions]) {
      const open = async (master, keyUid, uid, id, hidden) =>
        side.openWish(await side.readKey(keyOf(keyUid, master)), uid, id, hidden);
      const key = await side.readKey(keyOf(UID));
      const hidden = await side.hideWish(key, UID, ID, WISHES.Tamil);
      assert.deepEqual(await open(FAKE_MASTER, UID, UID, ID, hidden), WISHES.Tamil);

      const changed = (text) => (text[0] === "A" ? "B" : "A") + text.slice(1);
      const other = "RaviRaviRaviRaviRaviRavi0002";
      for (const wrong of [
        [FAKE_MASTER, other, UID, ID, hidden],
        [FAKE_MASTER, UID, other, ID, hidden],
        [FAKE_MASTER, other, other, ID, hidden],
        [FAKE_MASTER, UID, UID, "r2", hidden],
        [OTHER_MASTER, UID, UID, ID, hidden],
        [FAKE_MASTER, UID, UID, ID, { ...hidden, data: changed(hidden.data) }],
        [FAKE_MASTER, UID, UID, ID, { ...hidden, data: hidden.data.slice(0, -4) }],
        [FAKE_MASTER, UID, UID, ID, { ...hidden, iv: changed(hidden.iv) }],
        [FAKE_MASTER, UID, UID, ID, { ...hidden, v: 2 }],
        [FAKE_MASTER, UID, UID, ID, {}],
        [FAKE_MASTER, UID, UID, ID, null],
      ]) {
        await assert.rejects(open(...wrong));
      }
    }
  });

  test("the key can't be read out again", async () => {
    const key = await website.readKey(keyOf(UID));
    assert.equal(key.extractable, false);
  });

  test("the functions have the same code as the website", async () => {
    const read = async (file) => (await readFile(file, "utf8")).replaceAll("\r\n", "\n");
    const code = (text) => text.slice(text.indexOf("const VERSION")).replaceAll("export ", "");
    const ours = code(await read("src/utils/wishLock.js"));
    const theirs = code(await read("functions/wishLock.js"));
    assert.equal(theirs.replace(/\nmodule\.exports = .*\n$/, ""), ours);
  });
});

describe("the keys", () => {
  // Saved wishes depend on these values. If this test fails, never change the test.
  test("stay the same for ever", async () => {
    assert.equal(keyOf(UID), KEY_FOR_EVER);
    assert.equal(checkCode(FAKE_MASTER), CHECK_FOR_EVER);
    const opened = await website.openWish(await website.readKey(keyOf(UID)), UID, ID, HIDDEN_FOR_EVER);
    assert.deepEqual(opened, { by: "sms", phone: PHONE, text: "இனிய நாள்! 🎂" });
  });

  test("each user and each master key gives another one", () => {
    const keys = [keyOf(UID), keyOf("RaviRaviRaviRaviRaviRavi0002"), keyOf(UID, OTHER_MASTER)];
    assert.equal(new Set(keys).size, 3);
    for (const key of keys) assert.equal(Buffer.from(key, "base64").length, 32);
    assert.notEqual(checkCode(FAKE_MASTER), checkCode(OTHER_MASTER));
  });

  test("only 32 bytes as base64 are a master key; spaces around it don't matter", () => {
    assert.deepEqual(readMaster(` ${FAKE_MASTER}\r\n`), readMaster(FAKE_MASTER));
    for (const wrong of ["", "x", FAKE_MASTER.slice(0, -1), FAKE_MASTER.slice(4), `${FAKE_MASTER}AAAA`, `${FAKE_MASTER.slice(0, 9)} ${FAKE_MASTER.slice(9)}`]) {
      assert.throws(() => readMaster(wrong));
    }
  });

  test("checkWishKey.js prints the check code, and never the key", () => {
    const run = (input) =>
      spawnSync(process.execPath, ["functions/checkWishKey.js"], { input, encoding: "utf8" });
    const right = run(`${FAKE_MASTER}\r\n`);
    assert.equal(right.status, 0);
    assert.match(right.stdout, new RegExp(`^Check code: ${checkCode(FAKE_MASTER)}$`, "m"));
    assert.ok(!(right.stdout + right.stderr).includes(FAKE_MASTER.slice(0, 8)));
    const wrong = run("mistyped\n");
    assert.equal(wrong.status, 1);
    assert.doesNotMatch(wrong.stdout + wrong.stderr, /Check code|mistyped/);
    assert.equal(run("").status, 1);
  });
});

const KEY_FOR_EVER = "LPEWYwxBINjFyWJ2HmEDyFxQUZ+vLLXiGzVALrUm+w0=";
const CHECK_FOR_EVER = "b625d63c32b089e1";
const HIDDEN_FOR_EVER = {
  v: 1,
  iv: "S/ju4iR4VyFZzQY8",
  data: "/ulxjCtRHJAjn02Zr9Tkshh4on9Z/8LgiElIhjODy0Cw7m0gwDXn6iuYonqJSJViH96gUaQJF77AyHl6oilDK1Ae0z7HXL10j+4oGf5na6po95Sk1xlBVNtr/JnH",
};

test("the setting HIDE_WISHES_FOR", () => {
  const read = (setting) => {
    const { hides, ...rest } = readHideFor(setting);
    return { ...rest, meena: hides(UID), ravi: hides("RaviRaviRaviRaviRaviRavi0002") };
  };
  assert.deepEqual(read(""), { meena: false, ravi: false });
  assert.deepEqual(read(UID), { job: "hide", onlyUser: UID, meena: true, ravi: false });
  assert.deepEqual(read("all"), { job: "hide", meena: true, ravi: true });
  assert.deepEqual(read("undo"), { job: "undo", meena: false, ravi: false });
  for (const mistake of ["All", "ALL", " all", "none", "Undo", `${UID}x`, UID.slice(1), `${UID},${UID}`, " "]) {
    assert.deepEqual(read(mistake), { isMistake: true, meena: false, ravi: false }, mistake);
  }
});

test("whether a reminder has a wish, in either field", () => {
  const [wish, wishHidden] = [WISHES.Tamil, { v: 1, iv: "", data: "" }];
  for (const none of [{}, { wish: null }, { wish: null, wishHidden: null }]) {
    assert.equal(hasWish(none), false);
    assert.equal(wishToOpen(none), null);
  }
  assert.equal(hasWish({ wish }), true);
  assert.equal(hasWish({ wish: null, wishHidden }), true);
  assert.equal(wishToOpen({ wish: null, wishHidden }), wishHidden);
  assert.equal(wishToOpen({ wish, wishHidden: null }), null);
  assert.equal(wishToOpen({ wish, wishHidden }), null); // the readable one counts
  assert.equal(isSameWish(wish, { ...wish }), true);
  for (const change of [{ by: "sms" }, { phone: PHONE }, { text: "Hi" }]) {
    assert.equal(isSameWish(wish, { ...wish, ...change }), false);
  }
});
