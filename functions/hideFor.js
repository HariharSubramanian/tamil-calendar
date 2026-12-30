// ===========================================================================
// functions/hideFor.js
// Whose wishes are hidden, from the setting HIDE_WISHES_FOR:
//   ""        nobody
//   a user ID only that user
//   "all"     everyone
//   "undo"    nobody, and the daily job makes hidden wishes readable again
// Anything else is a mistake, and means nobody.
// ===========================================================================

const USER_ID = /^[A-Za-z0-9]{28}$/; // what Firebase gives everybody who signs in

const nobody = () => false;

// { hides, job, onlyUser }. `job` is what the daily job does: "hide", "undo" or nothing.
function readHideFor(setting) {
  if (setting === "") return { hides: nobody };
  if (setting === "undo") return { hides: nobody, job: "undo" };
  if (setting === "all") return { hides: () => true, job: "hide" };
  if (USER_ID.test(setting)) {
    return { hides: (uid) => uid === setting, job: "hide", onlyUser: setting };
  }
  return { hides: nobody, isMistake: true };
}

module.exports = { readHideFor };
