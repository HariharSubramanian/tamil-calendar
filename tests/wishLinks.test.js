// The links that open WhatsApp and SMS. They are read here, never opened.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  deviceKind,
  smsLink,
  whatsAppLink,
  wholeLetters,
} from "../src/utils/wishLinks.js";

const PHONE = "+919876543210";
const WISHES = [
  "Happy birthday Amma!",
  "இனிய பிறந்தநாள் வாழ்த்துகள் அப்பா!",
  "🎂 👨‍👩‍👧 ❤️ 🇮🇳",
  "one\ntwo\n\nthree",
  "Rock & roll #1? 100% + more = 'yes' \"no\" <b>/\\;,:@",
];

describe("the links", () => {
  test("their beginnings", () => {
    assert.equal(whatsAppLink(PHONE, "Hi"), "https://wa.me/919876543210?text=Hi");
    assert.equal(whatsAppLink(null, "Hi"), "https://wa.me/?text=Hi");
    assert.equal(smsLink(PHONE, "Hi", false), "sms:+919876543210?body=Hi");
    assert.equal(smsLink(PHONE, "Hi", true), "sms:+919876543210&body=Hi");
  });

  test("a space is %20 and a new line %0A", () => {
    assert.ok(whatsAppLink(null, "a b\nc").endsWith("?text=a%20b%0Ac"));
  });

  for (const wish of WISHES) {
    test(`arrives unchanged: ${JSON.stringify(wish)}`, () => {
      for (const link of [whatsAppLink(PHONE, wish), whatsAppLink(null, wish)]) {
        const url = new URL(link);
        assert.equal(url.host, "wa.me");
        assert.equal(url.hash, "");
        assert.deepEqual([...url.searchParams], [["text", wish]]);
      }
      for (const isApple of [true, false]) {
        const link = smsLink(PHONE, wish, isApple);
        const coded = link.slice(`sms:${PHONE}?body=`.length);
        assert.doesNotMatch(coded, /[&?#+\s]/);
        assert.equal(decodeURIComponent(coded), wish);
      }
    });
  }

  test("half an emoji is left out, and doesn't stop the page", () => {
    const cut = "Hi 🎂🎂".slice(0, -1);
    assert.equal(wholeLetters(cut), "Hi 🎂");
    assert.equal(wholeLetters("\uDF82Hi"), "Hi");
    for (const wish of WISHES) assert.equal(wholeLetters(wish), wish);
    assert.equal(new URL(whatsAppLink(null, cut)).searchParams.get("text"), "Hi 🎂");
    assert.ok(smsLink(PHONE, cut, true).includes("&body=Hi%20"));
  });
});

test("which device this is", () => {
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
  const kinds = [
    ["apple", "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)", 5],
    ["apple", "Mozilla/5.0 (iPad; CPU OS 12_0 like Mac OS X)", 5],
    ["apple", mac, 5], // an iPad since iPadOS 13
    ["laptop", mac, 0],
    ["android", "Mozilla/5.0 (Linux; Android 16; Pixel 7) Chrome/140 Mobile", 5],
    ["laptop", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140", 10],
  ];
  for (const [kind, userAgent, maxTouchPoints] of kinds) {
    assert.equal(deviceKind({ userAgent, maxTouchPoints }), kind, userAgent);
  }
});
