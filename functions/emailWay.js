// ===========================================================================
// functions/emailWay.js
// Who is on the new way of sending, from the setting EMAIL_DIRECT_FOR:
//   ""        nobody
//   a user ID only that user
//   "all"     everyone
// Anything else is a mistake, and means nobody.
// ===========================================================================

const USER_ID = /^[A-Za-z0-9]{28}$/; // what Firebase gives everybody who signs in

// { onlyUser }: the one user's ID, if there is one.
function readEmailWay(setting) {
  if (setting === "") return { isDirect: () => false, anybody: false };
  if (setting === "all") return { isDirect: () => true, anybody: true };
  if (USER_ID.test(setting)) {
    return { isDirect: (uid) => uid === setting, anybody: true, onlyUser: setting };
  }
  return { isDirect: () => false, anybody: false, isMistake: true };
}

module.exports = { readEmailWay };
