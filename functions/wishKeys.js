// The master key is 32 random bytes as base64. Each user's key is made from it and
// never saved. The check is a short code that shows whether it is the right master
// key; the key can't be worked out from it.
const { hkdfSync } = require("node:crypto");

function readMaster(secret) {
  const master = Buffer.from(secret.trim(), "base64");
  if (master.length !== 32 || master.toString("base64") !== secret.trim()) {
    throw new Error("The master key is not 32 bytes");
  }
  return master;
}
const make = (master, purpose, length) =>
  Buffer.from(hkdfSync("sha256", master, "ninaivootal", purpose, length));

const keyFor = (master, uid) => make(master, `user:v1:${uid}`, 32).toString("base64");
const checkOf = (master) => make(master, "check:v1", 8).toString("hex");

module.exports = { checkOf, keyFor, readMaster };
