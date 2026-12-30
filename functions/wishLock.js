// The same code as src/utils/wishLock.js, because the functions can't use files outside
// this folder. A test compares them: always change both.
//
// Locks a wish with AES-GCM, built into browsers. Tied to its user and reminder, so a
// copy put anywhere else doesn't open.
const VERSION = 1;
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const toText = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
const place = (uid, id) =>
  new TextEncoder().encode(JSON.stringify(["wish", VERSION, uid, id]));

// `key` is what getMyKey gives: 32 bytes as base64.
const readKey = (key) =>
  crypto.subtle.importKey("raw", toBytes(key), "AES-GCM", false, ["encrypt", "decrypt"]);

async function openWish(key, uid, id, hidden) {
  if (hidden?.v !== VERSION) throw new Error("Unknown kind of hidden wish");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toBytes(hidden.iv), additionalData: place(uid, id) },
    key,
    toBytes(hidden.data),
  );
  const { by, phone, text } = JSON.parse(new TextDecoder().decode(plain));
  return { by, phone, text };
}

// Opens the locked copy again before giving it, so a broken one is never saved.
async function hideWish(key, uid, id, { by, phone, text }) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wish = JSON.stringify({ by, phone, text });
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: place(uid, id) },
    key,
    new TextEncoder().encode(wish),
  );
  const hidden = { v: VERSION, iv: toText(iv), data: toText(new Uint8Array(data)) };
  if (JSON.stringify(await openWish(key, uid, id, hidden)) !== wish) {
    throw new Error("The hidden wish did not open");
  }
  return hidden;
}

module.exports = { hideWish, openWish, readKey };
