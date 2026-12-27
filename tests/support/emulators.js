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

export async function writeDocument(path, data) {
  const fields = Object.fromEntries(
    Object.entries(data).map(([name, value]) => [name, encode(value)]),
  );
  await call(`${FIRESTORE}/v1/${DOCUMENTS}/${path}`, {
    method: "PATCH",
    body: JSON.stringify({ fields }),
  });
}

export async function readDocument(path) {
  const found = await call(`${FIRESTORE}/v1/${DOCUMENTS}/${path}`);
  return found && decodeFields(found.fields);
}

export async function readCollection(path) {
  const found = await call(`${FIRESTORE}/v1/${DOCUMENTS}/${path}?pageSize=300`);
  return (found?.documents ?? []).map((d) => ({
    id: d.name.split("/").at(-1),
    ...decodeFields(d.fields),
  }));
}

export async function clearEverything() {
  await Promise.all([
    call(`${FIRESTORE}/emulator/v1/${DOCUMENTS}`, { method: "DELETE" }),
    call(`${AUTH}/emulator/v1/projects/${DEMO_PROJECT}/accounts`, {
      method: "DELETE",
    }),
  ]);
}
