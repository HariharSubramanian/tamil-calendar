// ===========================================================================
// functions/checkWishKey.js
// Run by hand: node functions/checkWishKey.js
// Asks for the master key of the hidden wishes, without showing it, and prints only its
// check code, for WISH_KEY_CHECK. The key can't be worked out from the code.
// ===========================================================================

const { createInterface } = require("node:readline");
const { Writable } = require("node:stream");
const { checkOf, readMaster } = require("./wishKeys");

// Everything typed or pasted is echoed here, and so to nobody.
const nowhere = new Writable({ write: (text, encoding, done) => done() });
const keyboard = createInterface({
  input: process.stdin,
  output: nowhere,
  terminal: true,
  historySize: 0,
});

let answered = false;
console.log("Paste or type the wish key and press Enter. Nothing shows while you type.");
keyboard.question("", (typed) => {
  answered = true;
  keyboard.close();
  try {
    console.log(`Check code: ${checkOf(readMaster(typed))}`);
  } catch {
    console.error("This is not a wish key. It has 44 characters and ends with =");
    process.exitCode = 1;
  }
});
keyboard.on("close", () => {
  if (!answered) process.exitCode = 1; // Ctrl+C
});
