// Reads and writes the local emulators directly, as an administrator, so a test
// can prepare data and check what was really saved.
import process from "node:process";
import { DEMO_PROJECT } from "./demoProject.js";
import { requireEmulators } from "./onlyEmulators.js";

requireEmulators();

const FIRESTORE = `http://${process.env.FIRESTORE_EMULATOR_HOST}`;
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
const DOCUMENTS = `projects/${DEMO_PROJECT}/databases/(default)/documents`;

async function call(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response.json();
}

function encode(value) {
  if (value === null) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return { integerValue: String(value) };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  if (typeof value === "object") return { mapValue: { fields: encodeFields(value) } };
  return { stringValue: value };
}

function decode(value) {
  const [type, content] = Object.entries(value)[0];
  if (type === "integerValue") return Number(content);
  if (type === "arrayValue") return (content.values ?? []).map(decode);
  if (type === "mapValue") return decodeFields(content.fields);
  return content;
}

function decodeFields(fields = {}) {
  return Object.fromEntries(
    Object.entries(fields).map(([name, value]) => [name, decode(value)]),
  );
}

const encodeFields = (data) =>
  Object.fromEntries(
    Object.entries(data).map(([name, value]) => [name, encode(value)]),
  );

export async function writeDocument(path, data) {
  const fields = encodeFields(data);
  await call(`${FIRESTORE}/v1/${DOCUMENTS}/${path}`, {
    method: "PATCH",
    body: JSON.stringify({ fields }),
  });
}

// Many at once: a list of [path, data].
export async function writeDocuments(list) {
  const writes = list.map(([path, data]) => ({
    update: { name: `${DOCUMENTS}/${path}`, fields: encodeFields(data) },
  }));
  for (let i = 0; i < writes.length; i += 500) {
    await call(`${FIRESTORE}/v1/${DOCUMENTS}:commit`, {
      method: "POST",
      body: JSON.stringify({ writes: writes.slice(i, i + 500) }),
    });
  }
}

// As if it had been deleted on another device.
export const deleteDocument = (path) =>
  call(`${FIRESTORE}/v1/${DOCUMENTS}/${path}`, { method: "DELETE" });

export async function readDocument(path) {
  const found = await call(`${FIRESTORE}/v1/${DOCUMENTS}/${path}`);
  return found && decodeFields(found.fields);
}

export async function readCollection(path) {
  const documents = [];
  let page = "";
  do {
    const found = await call(
      `${FIRESTORE}/v1/${DOCUMENTS}/${path}?pageSize=300&pageToken=${page}`,
    );
    documents.push(...(found?.documents ?? []));
    page = encodeURIComponent(found?.nextPageToken ?? "");
  } while (page);
  return documents.map((d) => ({
    id: d.name.split("/").at(-1),
    ...decodeFields(d.fields),
  }));
}

const ACCOUNTS = `${AUTH}/identitytoolkit.googleapis.com/v1/projects/${DEMO_PROJECT}/accounts`;

export async function accountExists(uid) {
  const found = await call(`${ACCOUNTS}:lookup`, {
    method: "POST",
    body: JSON.stringify({ localId: [uid] }),
  });
  return Boolean(found.users?.length);
}

// As if it had been deleted on another device.
export const deleteAccountElsewhere = (uid) =>
  call(`${ACCOUNTS}:delete`, {
    method: "POST",
    body: JSON.stringify({ localId: uid }),
  });

// The account that Google sign-in would give this person. Signing in later, in the
// browser, gives the same one.
export async function signInSample(google) {
  const { localId } = await call(
    `${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=not-a-real-key`,
    {
      method: "POST",
      body: JSON.stringify({
        postBody: `providerId=google.com&id_token=${encodeURIComponent(JSON.stringify(google))}`,
        requestUri: "http://localhost",
        returnSecureToken: true,
      }),
    },
  );
  return localId;
}

export async function clearEverything() {
  await Promise.all([
    call(`${FIRESTORE}/emulator/v1/${DOCUMENTS}`, { method: "DELETE" }),
    call(`${AUTH}/emulator/v1/projects/${DEMO_PROJECT}/accounts`, {
      method: "DELETE",
    }),
  ]);
}
