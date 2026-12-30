// Made-up keys for hidden wishes, made by the real functions/wishKeys.js, and the answers
// that the function getMyKey would give with them.
import { Buffer } from "node:buffer";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { checkOf, keyFor, readMaster } = require("../../functions/wishKeys.js");
const { hideWish, openWish, readKey } = require("../../functions/wishLock.js");

const fakeMaster = (letter) => Buffer.from(letter.repeat(32)).toString("base64");
export const FAKE_MASTER = fakeMaster("t"); // "t" for test: never a real one
export const OTHER_MASTER = fakeMaster("o");
export const checkCode = (master) => checkOf(readMaster(master));

export const keyOf = (uid, master = FAKE_MASTER) => keyFor(readMaster(master), uid);
export const lock = async (uid, id, wish) => hideWish(await readKey(keyOf(uid)), uid, id, wish);
export const unlock = async (uid, id, hidden) =>
  openWish(await readKey(keyOf(uid)), uid, id, hidden);

// The user in the pass that the emulator gives at sign-in. It is not signed.
export function userOf(authorization = "") {
  const [, content] = authorization.replace(/^Bearer /, "").split(".");
  return content && JSON.parse(Buffer.from(content, "base64url")).user_id;
}

// { status, body } for a call from this user.
export function answerWithKey(authorization, hide) {
  const uid = userOf(authorization);
  return uid
    ? { status: 200, body: { result: { key: keyOf(uid), hide } } }
    : { status: 401, body: { error: { status: "UNAUTHENTICATED", message: "Please sign in." } } };
}
