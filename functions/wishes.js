// ===========================================================================
// functions/wishes.js
// Saved wishes and their phone numbers are locked, so that nobody reads them by looking
// in the database. See "Hidden wishes" in README.md.
//
//   getMyKey          gives the website the signed-in user's own key
//   hideSavedWishes   once a day, hides wishes that are still readable, or with the
//                     setting "undo" makes hidden ones readable again
//
// Logs have user IDs, reminder IDs and counts only. Never log a wish, a number, a name,
// a key, or an error's own text, which could contain one.
//
// index.js loads this file before it starts Firebase and sets the region. So the region
// is written on each function, and admin.firestore() is called only inside them.
// ===========================================================================

const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret, defineString } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const { readHideFor } = require("./hideFor");
const { checkOf, keyFor, readMaster } = require("./wishKeys");
const { hideWish, openWish, readKey } = require("./wishLock");

const REGION = "asia-south1";
const AT_ONCE = 300; // reminders read in one page
const NO_NEW_REMINDERS_AFTER_MS = 480_000; // the job is stopped after 540 seconds

// Every user's key is made from this. If it is lost, hidden wishes are lost for ever.
const WISH_MASTER_KEY = defineSecret("WISH_MASTER_KEY");
// The check code of the right master key, from checkWishKey.js.
const WISH_KEY_CHECK = defineString("WISH_KEY_CHECK", { default: "" });
// Whose wishes are hidden. See hideFor.js.
const HIDE_WISHES_FOR = defineString("HIDE_WISHES_FOR", { default: "" });

// The master key, or null if it is missing or not the one that saved wishes need.
function findMaster() {
  try {
    const master = readMaster(WISH_MASTER_KEY.value());
    if (checkOf(master) === WISH_KEY_CHECK.value().trim()) return master;
  } catch {
    // It is not a key at all.
  }
  logger.error("The wish key is not the right one");
  return null;
}

function findSetting() {
  const setting = readHideFor(HIDE_WISHES_FOR.value());
  if (setting.isMistake) {
    logger.error("HIDE_WISHES_FOR must be empty, one user ID, all or undo");
  }
  return setting;
}

exports.getMyKey = onCall(
  { region: REGION, maxInstances: 5, secrets: [WISH_MASTER_KEY] },
  ({ auth }) => {
    const master = findMaster();
    if (!master) throw new HttpsError("unavailable", "Please try again later.");
    // Only from the sign-in. Whatever else the request says is ignored.
    if (!auth?.uid) throw new HttpsError("unauthenticated", "Please sign in.");
    return { key: keyFor(master, auth.uid), hide: findSetting().hides(auth.uid) };
  },
);

// ---------------------------------------------------------------------------
// The daily job
// ---------------------------------------------------------------------------

class StrangeWish extends Error {}

// Anything else was not saved by the app. It is left alone, because locking it would
// lose the parts we don't know.
function checkWish(wish) {
  const isRight =
    typeof wish === "object" &&
    Object.keys(wish).sort().join() === "by,phone,text" &&
    ["whatsapp", "sms"].includes(wish.by) &&
    (wish.phone === null || typeof wish.phone === "string") &&
    typeof wish.text === "string";
  if (!isRight) throw new StrangeWish();
}

const isEmpty = (value) => value === null || value === undefined;

// For each job: does this reminder need a change, and which one? If both fields hold a
// wish, the readable one counts, because only an old open page can have saved it.
const JOBS = {
  hide: {
    isNeeded: ({ wish }) => !isEmpty(wish),
    async change({ wish }, key, uid, id) {
      checkWish(wish);
      // hideWish opens the locked copy and compares it before giving it.
      return { wish: null, wishHidden: await hideWish(key, uid, id, wish) };
    },
  },
  undo: {
    isNeeded: ({ wishHidden }) => !isEmpty(wishHidden),
    async change({ wish, wishHidden }, key, uid, id) {
      const readable = isEmpty(wish) ? await openWish(key, uid, id, wishHidden) : wish;
      checkWish(readable);
      return { wish: readable, wishHidden: null };
    },
  },
};

// Changes one reminder, from its latest copy. True if it was changed.
function changeOne(db, ref, job, key, uid) {
  return db.runTransaction(async (transaction) => {
    const latest = (await transaction.get(ref)).data();
    if (!latest || !job.isNeeded(latest)) return false; // deleted or edited meanwhile
    transaction.update(ref, await job.change(latest, key, uid, ref.id));
    return true;
  });
}

async function changeAll(db, master, { job: name, onlyUser }, startedAt) {
  const job = JOBS[name];
  const count = { changed: 0, right: 0, failed: 0 };
  const reminders = onlyUser
    ? db.collection(`users/${onlyUser}/reminders`)
    : db.collectionGroup("reminders");
  // Sorted by where they are, which needs no index.
  const inOrder = reminders
    .orderBy(admin.firestore.FieldPath.documentId())
    .select("wish", "wishHidden")
    .limit(AT_ONCE);

  let last = null;
  do {
    const { docs } = await (last ? inOrder.startAfter(last) : inOrder).get();
    for (const doc of docs) {
      const [users, uid, collection, id, ...deeper] = doc.ref.path.split("/");
      if (users !== "users" || collection !== "reminders" || deeper.length > 0) continue;
      if (!job.isNeeded(doc.data())) {
        count.right++;
        continue;
      }
      if (Date.now() - startedAt > NO_NEW_REMINDERS_AFTER_MS) {
        logger.warn("Out of time, the next run goes on");
        return count;
      }
      try {
        const key = await readKey(keyFor(master, uid));
        if (await changeOne(db, doc.ref, job, key, uid)) count.changed++;
        else count.right++;
      } catch (error) {
        count.failed++;
        logger.error(
          error instanceof StrangeWish
            ? "This wish has an unknown form, so it was left alone"
            : "This wish could not be changed",
          { uid, id },
        );
      }
    }
    last = docs.length === AT_ONCE ? docs.at(-1) : null;
  } while (last);
  return count;
}

// Never repeated after a failure: the next day does that.
exports.hideSavedWishes = onSchedule(
  {
    schedule: "30 3 * * *",
    timeZone: "Asia/Kolkata",
    region: REGION,
    timeoutSeconds: 540,
    retryCount: 0,
    maxInstances: 1,
    secrets: [WISH_MASTER_KEY],
  },
  async () => {
    const startedAt = Date.now();
    const master = findMaster();
    if (!master) return;
    const setting = findSetting();
    if (!setting.job) {
      logger.info("Nothing to do: no wishes are being hidden");
      return;
    }
    let count;
    try {
      count = await changeAll(admin.firestore(), master, setting, startedAt);
    } catch {
      logger.error("The reminders could not be read, the next run goes on");
      return;
    }
    logger.info("Wishes finished", { job: setting.job, ...count });
    if (count.failed > 0) logger.error("Some wishes failed", { failed: count.failed });
  },
);
