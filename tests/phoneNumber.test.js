// Phone numbers typed on the form. None of them is called or opened.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readPhone, showPhone } from "../src/utils/phoneNumber.js";

describe("what counts as a phone number", () => {
  const same = {
    "+919876543210": [
      "9876543210",
      "09876543210",
      "919876543210",
      "+919876543210",
      "00919876543210",
      " 98765 43210 ",
      "98765-43210",
      "98765–43210", // a long dash
      "+91 (98765) 43210",
      "+91.98765.43210",
      "[98765] {43210}",
      "\u202A+91 98765 43210\u202C", // hidden characters from a phone's contacts
      "\u200E98765\u00A043210\u200B\uFEFF",
      "98765\u201143210", // a dash that keeps a line together
      "\t98765\n43210",
    ],
    "+916000000000": ["6000000000", "06000000000"],
    "+919198765432": ["9198765432"], // starts with 91, and is a whole number
    "+12025550123": ["+1 (202) 555-0123", "001 202 555 0123"],
    "+447700900123": ["+44 7700 900123", "00447700900123"],
    "+12345678": ["+12345678"], // the shortest and the longest
    "+123456789012345": ["+123456789012345"],
  };
  for (const [phone, typed] of Object.entries(same)) {
    for (const text of typed) {
      test(JSON.stringify(text), () => assert.equal(readPhone(text), phone));
    }
  }

  test("an empty box is not a mistake", () => {
    for (const text of ["", "  ", "\u200B"]) assert.equal(readPhone(text), null);
  });

  for (const text of [
    "5876543210", // Indian numbers start with 6 to 9
    "987654321",
    "98765432101",
    "+91 98765 4321", // too short, and not a number of another country
    "+91 98765 43210 12",
    "+91 58765 43210",
    "0 0 0",
    "+1234567",
    "+1234567890123456",
    "+0123456789",
    "12025550123", // another country without its +
    "+",
    "++919876543210",
    "98765+43210",
    "98765 43210 98765 43211", // two numbers
    "98765 43210, 98765 43211",
    "98765 43210 / 98765 43211",
    "+919876543210+919876543211",
    "98765 43210 or 98765 43211",
    "Amma 9876543210",
    "9876543210 x12",
    "९८७६५४३२१०",
  ]) {
    test(`${text} is a mistake`, () => assert.equal(readPhone(text), undefined));
  }
});

test("how a number is shown, and typed again when editing", () => {
  assert.equal(showPhone("+919876543210"), "+91 98765 43210");
  assert.equal(showPhone("+447700900123"), "+447700900123");
  for (const phone of ["+919876543210", "+447700900123", "+12345678"]) {
    assert.equal(readPhone(showPhone(phone)), phone);
  }
});
