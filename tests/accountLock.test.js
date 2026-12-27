// The lock that other tabs wait for while an account is being deleted. A small
// stand-in plays the browser's part, because not every Node version has locks.
import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as nextTurn } from "node:timers/promises";
import { whileDeletingAccount } from "../src/firebase/accountLock.js";

const WAITING_LIMIT = 20_000;
const original = {
  navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
  timeout: Object.getOwnPropertyDescriptor(AbortSignal, "timeout"),
};
let grant; // gives the lock to whoever is waiting

// Like the browser: the signal counts only until the lock is granted.
function request(name, { signal }, work) {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop);
    grant = () => {
      signal.removeEventListener("abort", stop);
      resolve(work());
    };
  });
}

function use(locks) {
  Object.defineProperty(globalThis, "navigator", {
    value: { locks },
    configurable: true,
  });
}

beforeEach(() => {
  delete AbortSignal.timeout; // as on iOS 15, and Chrome before 103
  mock.timers.enable({ apis: ["setTimeout"] });
  use({ request });
});
afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
  Object.defineProperty(AbortSignal, "timeout", original.timeout);
  if (original.navigator) {
    Object.defineProperty(globalThis, "navigator", original.navigator);
  } else {
    delete globalThis.navigator;
  }
});

test("waiting for the lock ends after 20 seconds, and the work never starts", async () => {
  const work = mock.fn();
  const result = whileDeletingAccount("meena", work);
  let ended = false;
  result.catch(() => (ended = true));
  mock.timers.tick(WAITING_LIMIT - 1);
  await nextTurn();
  assert.equal(ended, false);
  mock.timers.tick(1);
  await assert.rejects(result, { name: "AbortError" });
  assert.equal(work.mock.callCount(), 0);
});

test("once the lock is granted, the work may take longer", async () => {
  const abort = mock.method(AbortController.prototype, "abort");
  let finish;
  const work = () => new Promise((resolve) => (finish = resolve));
  const result = whileDeletingAccount("meena", work);
  mock.timers.tick(WAITING_LIMIT - 1);
  grant();
  mock.timers.tick(WAITING_LIMIT * 5);
  finish("done");
  assert.equal(await result, "done");
  assert.equal(abort.mock.callCount(), 0); // the timer was cleared
});

test("the timer is also cleared when the request fails at once", async () => {
  const abort = mock.method(AbortController.prototype, "abort");
  use({ request: () => Promise.reject(new Error("refused")) });
  await assert.rejects(whileDeletingAccount("meena", () => {}), /refused/);
  mock.timers.tick(WAITING_LIMIT * 5);
  assert.equal(abort.mock.callCount(), 0);
});

test("without locks the work simply runs", async () => {
  use(undefined);
  assert.equal(await whileDeletingAccount("meena", async () => "done"), "done");
});
