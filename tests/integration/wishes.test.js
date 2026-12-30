// Hidden wishes: the real functions getMyKey and hideSavedWishes (functions/wishes.js) and
// the website's own code, against the local emulators, with made-up keys.
import { after, afterEach, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import process from "node:process";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { accounts, auth, closeApp, reminders, signInAsNewUser, signOutUser } from "../support/app.js";
import {
  clearEverything,
  deleteDocument,
  readCollection,
  readDocument,
  writeDocument,
  writeDocuments,
} from "../support/emulators.js";
import { FAKE_MASTER, OTHER_MASTER, checkCode, keyOf, lock, unlock } from "../support/wishKeys.js";

// Everything the functions log.
let logs = [];
for (const name of ["log", "info", "warn", "error"]) {
  const original = console[name];
  console[name] = (...all) => {
    if (String(all[0]).startsWith('{"')) logs.push(JSON.parse(all[0]));
    else original(...all);
  };
}

const require = createRequire(import.meta.url);
const { dailyDigest, getMyKey, hideSavedWishes } = require("../../functions/index.js");
const admin = require("../../functions/node_modules/firebase-admin");
const express = require("../../functions/node_modules/express");
const db = admin.firestore();

// getMyKey on this computer, as the website reaches it.
const requests = [];
let mayAnswer = Promise.resolve();
const web = express();
web.use(express.json(), async (request, response, next) => {
  requests.push(JSON.stringify(request.body));
  await mayAnswer;
  next();
});
web.all("/:project/asia-south1/getMyKey", getMyKey);
const server = await new Promise((resolve) => {
  const started = web.listen(0, "127.0.0.1", () => resolve(started));
});
const functions = getFunctions(auth.app, "asia-south1");
connectFunctionsEmulator(functions, "127.0.0.1", server.address().port);
const askDirectly = (data) => httpsCallable(functions, "getMyKey")(data);
const website = await import("../../src/firebase/wishKey.js");

const MEENA = "MeenaMeenaMeenaMeenaMeena001";
const RAVI = "RaviRaviRaviRaviRaviRavi0002";
const WISH = { by: "sms", phone: "+447700900123", text: "இனிய நாள்!\nSecret 🎂 & #1" };
const OTHER = { by: "whatsapp", phone: null, text: "Secret two" };
const WRONG_KEY = "The wish key is not the right one";
const FAILED = "Some wishes failed";
const STRANGE = "This wish has an unknown form, so it was left alone";
const NOT_CHANGED = "This wish could not be changed";

const setKeys = (master, check, hideFor) =>
  Object.assign(process.env, { WISH_MASTER_KEY: master, WISH_KEY_CHECK: check, HIDE_WISHES_FOR: hideFor });
const hideFor = (setting) => setKeys(`${FAKE_MASTER}\r\n`, checkCode(FAKE_MASTER), setting);

// A reminder with every field the app saves. The label is what must not be in a log.
const reminder = (fields) => ({
  type: "dob",
  occasion: "birthday",
  label: "Secret Amma",
  day: 15,
  month: 1,
  year: null,
  alertMessage: "Secret note",
  emailMe: true,
  earlyDays: 7,
  occurrences: ["2027-01-15"],
  wishDoneFor: "2026-01-15",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-02-01T00:00:00Z"),
  ...fields,
});
const place = (uid, id) => `users/${uid}/reminders/${id}`;
const add = (uid, id, fields) => writeDocument(place(uid, id), reminder(fields));
const read = (uid, id) => readDocument(place(uid, id));
const rest = ({ wish, wishHidden, ...others }) => (void wish, void wishHidden, others);

async function expectReadable(uid, id, wish = WISH) {
  const saved = await read(uid, id);
  assert.deepEqual(saved.wish, wish);
  assert.equal(saved.wishHidden ?? null, null);
}
async function expectHidden(uid, id, wish = WISH) {
  const saved = await read(uid, id);
  assert.equal(saved.wish, null);
  assert.deepEqual(await unlock(uid, id, saved.wishHidden), wish);
  assert.doesNotMatch(JSON.stringify([saved.wish, saved.wishHidden]), /Secret|7700/);
}

const allLogs = [];
function takeErrors() {
  const errors = logs
    .filter((l) => l.severity === "ERROR")
    .map((l) => l.message.split("\n")[0].replace(/^Error: /, ""));
  allLogs.push(...logs);
  logs = [];
  return errors;
}
// Runs the job. Gives its counts, and checks which errors it logged.
async function run(errors = []) {
  logs = [];
  await hideSavedWishes.run({});
  const last = logs.find((l) => l.message === "Wishes finished");
  assert.deepEqual(takeErrors(), errors);
  return last && [last.changed, last.right, last.failed];
}

beforeEach(async () => {
  hideFor("all");
  requests.length = 0;
  await clearEverything();
});
afterEach(async () => {
  mock.restoreAll();
  mock.timers.reset();
  await signOutUser();
  assert.deepEqual(takeErrors(), []);
  const logged = JSON.stringify(allLogs);
  assert.doesNotMatch(logged, /Secret|7700|Amma|whatsapp|sms/);
  for (const master of [FAKE_MASTER, OTHER_MASTER]) {
    assert.ok(!logged.includes(master));
    for (const uid of [MEENA, RAVI]) assert.ok(!logged.includes(keyOf(uid, master)));
  }
});
after(async () => {
  assert.ok(allLogs.length > 20);
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await Promise.all([closeApp(), admin.app().delete()]);
});

test("both functions get the master key, and where and when they run", () => {
  for (const run of [getMyKey, hideSavedWishes]) {
    assert.deepEqual(run.__endpoint.secretEnvironmentVariables, [{ key: "WISH_MASTER_KEY" }]);
    assert.deepEqual(run.__endpoint.region, ["asia-south1"]);
  }
  assert.equal(getMyKey.__endpoint.maxInstances, 5);
  const { maxInstances, timeoutSeconds, scheduleTrigger } = hideSavedWishes.__endpoint;
  assert.deepEqual([maxInstances, timeoutSeconds], [1, 540]);
  assert.equal(scheduleTrigger.schedule, "30 3 * * *");
  assert.equal(scheduleTrigger.timeZone, "Asia/Kolkata");
  assert.equal(scheduleTrigger.retryConfig.retryCount, 0);
  // The emails don't get it.
  assert.doesNotMatch(JSON.stringify(dailyDigest.__endpoint), /WISH/);
});

describe("getMyKey", () => {
  test("signed out is refused", async () => {
    await assert.rejects(askDirectly(), { code: "functions/unauthenticated" });
    await assert.rejects(askDirectly({ uid: MEENA }), { code: "functions/unauthenticated" });
  });

  test("the key is the signed-in user's, whatever the request says", async () => {
    const { uid } = await signInAsNewUser();
    const right = { key: keyOf(uid), hide: true };
    for (const data of [undefined, { uid: MEENA }, { auth: { uid: MEENA }, user: MEENA }]) {
      assert.deepEqual((await askDirectly(data)).data, right);
    }
  });

  test("two users get different keys", async () => {
    const keys = [];
    for (let i = 0; i < 2; i++) {
      await signInAsNewUser();
      keys.push((await askDirectly()).data.key);
    }
    assert.notEqual(keys[0], keys[1]);
  });

  test("whether hiding is on comes from the setting", async () => {
    const { uid } = await signInAsNewUser();
    for (const [setting, hide] of [["", false], ["all", true], ["undo", false], [MEENA, false], [uid, true]]) {
      hideFor(setting);
      assert.equal((await askDirectly()).data.hide, hide, setting);
    }
    hideFor("everyone");
    assert.equal((await askDirectly()).data.hide, false);
    assert.deepEqual(takeErrors(), ["HIDE_WISHES_FOR must be empty, one user ID, all or undo"]);
  });

  test("with a wrong, empty or missing key or check, nobody gets one", async () => {
    await signInAsNewUser();
    for (const [master, check] of WRONG_KEYS) {
      setKeys(master, check, "all");
      if (master === undefined) delete process.env.WISH_MASTER_KEY;
      await assert.rejects(askDirectly(), { code: "functions/unavailable" });
      assert.deepEqual(takeErrors(), [WRONG_KEY]);
    }
  });
});

const WRONG_KEYS = [
  [OTHER_MASTER, checkCode(FAKE_MASTER)],
  [FAKE_MASTER, checkCode(OTHER_MASTER)],
  [FAKE_MASTER, ""],
  ["", checkCode(FAKE_MASTER)],
  ["", ""],
  ["not a key", checkCode(FAKE_MASTER)],
  [undefined, checkCode(FAKE_MASTER)],
];

describe("the website and the functions together", () => {
  test("a wish hidden by one is opened by the other, and the website never sends it", async () => {
    const { uid } = await signInAsNewUser();
    const ref = reminders.newReminderRef(uid);
    const fields = await website.lockForSaving(uid, ref.id, WISH);
    assert.equal(fields.wish, null);
    await reminders.addReminder(ref, { ...reminder(), ...fields });
    await expectHidden(uid, ref.id);

    hideFor("undo");
    assert.deepEqual(await run(), [1, 0, 0]);
    await expectReadable(uid, ref.id);
    hideFor("all");
    assert.deepEqual(await run(), [1, 0, 0]);
    const { wishHidden } = await reminders.getReminder(uid, ref.id);
    assert.deepEqual(await website.openSavedWish(uid, ref.id, wishHidden), WISH);
    assert.ok(requests.length > 0);
    assert.doesNotMatch(requests.join(), /Secret|7700/);
  });

  test("a kept key opens wishes, but every save asks again", async () => {
    const { uid } = await signInAsNewUser();
    const hidden = await lock(uid, "r1", WISH);
    for (let i = 0; i < 3; i++) await website.openSavedWish(uid, "r1", hidden);
    assert.equal(requests.length, 1);
    assert.equal((await website.lockForSaving(uid, "r1", WISH)).wish, null);
    hideFor("");
    assert.deepEqual(await website.lockForSaving(uid, "r1", WISH), { wish: WISH, wishHidden: null });
    assert.equal(requests.length, 3);
    await signOutUser();
    await assert.rejects(website.openSavedWish(uid, "r1", hidden));
    assert.equal(requests.length, 3);
  });

  test("a failed answer is not kept, and nothing is saved without one", async () => {
    const { uid } = await signInAsNewUser();
    setKeys(OTHER_MASTER, checkCode(FAKE_MASTER), "all");
    const hidden = await lock(uid, "r1", WISH);
    await assert.rejects(website.openSavedWish(uid, "r1", hidden));
    await assert.rejects(website.lockForSaving(uid, "r1", WISH));
    assert.deepEqual(takeErrors(), [WRONG_KEY, WRONG_KEY]);
    hideFor("all");
    assert.deepEqual(await website.openSavedWish(uid, "r1", hidden), WISH);
  });

  test("another user, or one who signs in while the answer is on its way, gets nothing", async () => {
    const { uid } = await signInAsNewUser();
    const hidden = await lock(uid, "r1", WISH);
    let answer;
    mayAnswer = new Promise((resolve) => (answer = resolve));
    const waiting = [website.openSavedWish(uid, "r1", hidden), website.lockForSaving(uid, "r1", WISH)];
    const results = Promise.allSettled(waiting);
    while (requests.length < 2) await new Promise((resolve) => setTimeout(resolve, 10));
    const other = await signInAsNewUser();
    answer();
    assert.deepEqual((await results).map((r) => r.status), ["rejected", "rejected"]);
    await assert.rejects(website.openSavedWish(uid, "r1", hidden));
    await assert.rejects(website.openSavedWish(other.uid, "r1", hidden));
    await assert.rejects(website.lockForSaving(uid, "r1", WISH));
  });

  test("deleting the account removes hidden wishes too", async () => {
    const user = await signInAsNewUser();
    const wishHidden = await lock(user.uid, "r1", WISH);
    await add(user.uid, "r1", { wish: null, wishHidden });
    await add(user.uid, "r2", { wish: OTHER, wishHidden });
    await accounts.deleteAccount(user);
    assert.deepEqual(await readCollection(`users/${user.uid}/reminders`), []);
    assert.deepEqual(await run(), [0, 0, 0]);
  });
});

describe("the daily job", () => {
  test("hide, undo and hide again: the same wish, and every other field too", async () => {
    await writeDocument(`users/${MEENA}`, { notifyByEmail: true }); // Ravi has no profile
    for (const uid of [MEENA, RAVI]) {
      await add(uid, "r1", { wish: WISH });
      await add(uid, "r2", { wish: OTHER, wishHidden: null });
      await add(uid, "r3", { wish: null });
      await add(uid, "r4", {});
    }
    const before = await readCollection(`users/${MEENA}/reminders`);
    const expectRestTheSame = async () =>
      assert.deepEqual((await readCollection(`users/${MEENA}/reminders`)).map(rest), before.map(rest));

    for (const setting of ["all", "undo", "all"]) {
      hideFor(setting);
      assert.deepEqual(await run(), [4, 4, 0]);
      const expected = setting === "undo" ? expectReadable : expectHidden;
      for (const uid of [MEENA, RAVI]) {
        await expected(uid, "r1", WISH);
        await expected(uid, "r2", OTHER);
      }
      await expectRestTheSame();
      const once = await readCollection(`users/${MEENA}/reminders`);
      assert.deepEqual(await run(), [0, 8, 0]);
      assert.deepEqual(await readCollection(`users/${MEENA}/reminders`), once);
    }
    assert.deepEqual(await readDocument(`users/${MEENA}`), { notifyByEmail: true });
    assert.equal(await readDocument(`users/${RAVI}`), null);
  });

  test("both fields filled: the readable wish counts", async () => {
    for (const [setting, expected] of [["all", expectHidden], ["undo", expectReadable]]) {
      await add(MEENA, "r1", { wish: OTHER, wishHidden: await lock(MEENA, "r1", WISH) });
      hideFor(setting);
      assert.deepEqual(await run(), [1, 0, 0]);
      await expected(MEENA, "r1", OTHER);
    }
  });

  test("only one user, or nobody", async () => {
    await add(MEENA, "r1", { wish: WISH });
    await add(RAVI, "r1", { wish: WISH });
    hideFor("");
    assert.equal(await run(), undefined);
    hideFor("everyone");
    assert.equal(await run(["HIDE_WISHES_FOR must be empty, one user ID, all or undo"]), undefined);
    await expectReadable(MEENA, "r1");
    hideFor(MEENA);
    assert.deepEqual(await run(), [1, 0, 0]);
    await expectHidden(MEENA, "r1");
    await expectReadable(RAVI, "r1");
  });

  test("reminders in any other place are left alone", async () => {
    const elsewhere = [
      `people/${MEENA}/reminders/r1`,
      "reminders/r1",
      `users/${MEENA}/old/x/reminders/r1`,
      `users/${MEENA}/birthdays/r1`,
    ];
    await writeDocuments(elsewhere.map((path) => [path, reminder({ wish: WISH })]));
    await add(MEENA, "r1", { wish: WISH });
    assert.deepEqual(await run(), [1, 0, 0]);
    for (const path of elsewhere) assert.deepEqual((await readDocument(path)).wish, WISH);
  });

  test("a wrong, empty or missing key changes nothing", async () => {
    await add(MEENA, "r1", { wish: WISH });
    await add(MEENA, "r2", { wish: null, wishHidden: await lock(MEENA, "r2", WISH) });
    const before = await readCollection(`users/${MEENA}/reminders`);
    for (const setting of ["", "all", "undo"]) {
      for (const [master, check] of WRONG_KEYS) {
        setKeys(master, check, setting);
        if (master === undefined) delete process.env.WISH_MASTER_KEY;
        assert.equal(await run([WRONG_KEY]), undefined);
      }
    }
    assert.deepEqual(await readCollection(`users/${MEENA}/reminders`), before);
  });

  test("strange data is left alone, and doesn't stop the others", async () => {
    const strange = [
      "text",
      7,
      true,
      [],
      {},
      { by: "sms", phone: null },
      { ...WISH, extra: 1 },
      { ...WISH, by: "post" },
      { ...WISH, phone: 7700 },
      { ...WISH, text: null },
    ];
    for (const [i, wish] of strange.entries()) await add(MEENA, `a${i}`, { wish });
    await add(MEENA, "b", { wish: WISH });
    const before = await readCollection(`users/${MEENA}/reminders`);
    const errors = [...strange.map(() => STRANGE), FAILED];
    assert.deepEqual(await run(errors), [1, 0, strange.length]);
    await expectHidden(MEENA, "b");
    const after = await readCollection(`users/${MEENA}/reminders`);
    assert.deepEqual(after.slice(0, -1), before.slice(0, -1));
  });

  test("hidden wishes that can't be opened are left alone by undo", async () => {
    const right = await lock(MEENA, "r1", WISH);
    const broken = [
      right, // moved here from another reminder
      { ...right, v: 2 },
      { v: 1, iv: "", data: "" },
      "text",
      await lock(RAVI, "a4", WISH),
    ];
    for (const [i, wishHidden] of broken.entries()) await add(MEENA, `a${i}`, { wish: null, wishHidden });
    await add(MEENA, "r1", { wish: null, wishHidden: right });
    const before = await readCollection(`users/${MEENA}/reminders`);
    hideFor("undo");
    assert.deepEqual(await run([...broken.map(() => NOT_CHANGED), FAILED]), [1, 0, broken.length]);
    await expectReadable(MEENA, "r1");
    const after = await readCollection(`users/${MEENA}/reminders`);
    assert.deepEqual(after.slice(0, -1), before.slice(0, -1));
  });

  test("more reminders than one page, for several users", async () => {
    const list = Array.from({ length: 650 }, (_, i) => [
      place(i % 2 ? MEENA : RAVI, `r${String(i).padStart(3, "0")}`),
      reminder({ wish: i % 13 ? null : WISH }),
    ]);
    await writeDocuments(list);
    assert.deepEqual(await run(), [50, 600, 0]);
    await expectHidden(RAVI, "r000");
    await expectHidden(MEENA, "r637");
  });

  test("after 480 seconds no new reminder is started, and the next run goes on", async () => {
    for (const id of ["r1", "r2", "r3"]) await add(MEENA, id, { wish: WISH });
    mock.timers.enable({ apis: ["Date"], now: Date.now() });
    const original = db.runTransaction.bind(db);
    mock.method(db, "runTransaction", async (work) => {
      const result = await original(work);
      mock.timers.setTime(Date.now() + 250_000);
      return result;
    });
    assert.deepEqual(await run(), [2, 0, 0]);
    mock.restoreAll();
    await expectReadable(MEENA, "r3");
    assert.deepEqual(await run(), [1, 2, 0]);
    await expectHidden(MEENA, "r3");
  });

  test("when the reminders can't be read, it says so and changes nothing", async () => {
    await add(MEENA, "r1", { wish: WISH });
    mock.method(db, "collectionGroup", () => {
      throw new Error("Secret text of an error");
    });
    assert.equal(await run(["The reminders could not be read, the next run goes on"]), undefined);
    await expectReadable(MEENA, "r1");
  });
});

// Between reading the list and writing, as another device would do it.
describe("a change at the same moment", () => {
  function beforeEachTransaction(change) {
    const original = db.runTransaction.bind(db);
    mock.method(db, "runTransaction", async (work) => {
      await change();
      return original(work);
    });
  }
  for (const [setting, start] of [
    ["all", async () => ({ wish: WISH })],
    ["undo", async () => ({ wish: null, wishHidden: await lock(MEENA, "r1", WISH) })],
  ]) {
    const expected = setting === "all" ? expectHidden : expectReadable;

    test(`${setting}: an edited wish is the one that counts`, async () => {
      await add(MEENA, "r1", await start());
      hideFor(setting);
      beforeEachTransaction(() => add(MEENA, "r1", { wish: OTHER, wishHidden: null, label: "New" }));
      assert.deepEqual(await run(), setting === "all" ? [1, 0, 0] : [0, 1, 0]);
      await expected(MEENA, "r1", OTHER);
      assert.equal((await read(MEENA, "r1")).label, "New");
    });

    test(`${setting}: a removed wish stays removed`, async () => {
      await add(MEENA, "r1", await start());
      hideFor(setting);
      beforeEachTransaction(() => add(MEENA, "r1", { wish: null, wishHidden: null }));
      assert.deepEqual(await run(), [0, 1, 0]);
      const { wish, wishHidden } = await read(MEENA, "r1");
      assert.deepEqual([wish, wishHidden], [null, null]);
    });

    test(`${setting}: a deleted reminder doesn't come back`, async () => {
      await add(MEENA, "r1", await start());
      hideFor(setting);
      beforeEachTransaction(() => deleteDocument(place(MEENA, "r1")));
      assert.deepEqual(await run(), [0, 1, 0]);
      assert.equal(await read(MEENA, "r1"), null);
    });

    test(`${setting}: an edit after the job has read the reminder is not lost`, async () => {
      await add(MEENA, "r1", await start());
      hideFor(setting);
      let edit;
      const original = db.runTransaction.bind(db);
      mock.method(db, "runTransaction", (work) =>
        original(async (transaction) => {
          const result = await work(transaction);
          // Read and prepared, but not saved yet.
          edit ??= db.doc(place(MEENA, "r1")).update({ wish: OTHER, wishHidden: null });
          return result;
        }),
      );
      await run();
      mock.restoreAll();
      await edit;
      await expectReadable(MEENA, "r1", OTHER);
      await run();
      await expected(MEENA, "r1", OTHER);
    });
  }
});

describe("a stop at any step leaves each wish readable or hidden", () => {
  const stop = () => {
    throw new Error("Secret: stopped");
  };
  // Where the second of three reminders stops.
  const STEPS = {
    "before it starts": { start: stop },
    "before reading": { get: stop },
    "after reading": { gotten: stop },
    "before writing": { update: stop },
    "after writing, before it is final": { updated: stop },
    "after it is final, when the answer is lost": { end: stop },
  };
  for (const [setting, from, to] of [
    ["all", expectReadable, expectHidden],
    ["undo", expectHidden, expectReadable],
  ]) {
    for (const [name, on] of Object.entries(STEPS)) {
      test(`${setting}: ${name}`, async () => {
        for (const id of ["r1", "r2", "r3"]) {
          const wishHidden = setting === "undo" ? await lock(MEENA, id, WISH) : null;
          await add(MEENA, id, { wish: wishHidden ? null : WISH, wishHidden });
        }
        hideFor(setting);
        let count = 0;
        const original = db.runTransaction.bind(db);
        mock.method(db, "runTransaction", async (work) => {
          const at = ++count === 2 ? on : {};
          at.start?.();
          const result = await original((transaction) =>
            work({
              async get(ref) {
                at.get?.();
                const found = await transaction.get(ref);
                at.gotten?.();
                return found;
              },
              update(ref, changes) {
                at.update?.();
                transaction.update(ref, changes);
                at.updated?.();
              },
            }),
          );
          at.end?.();
          return result;
        });
        assert.deepEqual(await run([NOT_CHANGED, FAILED]), [2, 0, 1]);
        mock.restoreAll();
        await to(MEENA, "r1");
        await (on.end ? to : from)(MEENA, "r2");
        await to(MEENA, "r3");
        assert.deepEqual(await run(), on.end ? [0, 3, 0] : [1, 2, 0]);
        for (const id of ["r1", "r2", "r3"]) await to(MEENA, id);
      });
    }
  }
});
