// ===========================================================================
// src/utils/wishLinks.js
// LOGIC ONLY — the links that open WhatsApp or SMS with a wish already typed.
// Nothing is sent: the user presses Send there.
//
// encodeURIComponent and not URLSearchParams, which writes a space as "+", and
// WhatsApp and SMS would show the "+".
// ===========================================================================

export const WISH_LENGTH = 500;

// Without broken halves of an emoji, which can be left when a long text is cut.
// encodeURIComponent stops the page on one, and the database refuses it.
export const wholeLetters = (text) => text.replace(/\p{Surrogate}/gu, "");

const encode = (text) => encodeURIComponent(wholeLetters(text));

// Without a number, WhatsApp asks for a person or a group.
export function whatsAppLink(phone, text) {
  return `https://wa.me/${phone ? phone.slice(1) : ""}?text=${encode(text)}`;
}

// iPhones and iPads want "&" where all others want "?".
export function smsLink(phone, text, isApple) {
  return `sms:${phone}${isApple ? "&" : "?"}body=${encode(text)}`;
}

// What kind of device this is: "apple", "android", or "laptop", which has no SMS.
// An iPad says it is a Mac, but no Mac has a touch screen.
export function deviceKind({ userAgent, maxTouchPoints }) {
  if (/iPhone|iPad|iPod/.test(userAgent)) return "apple";
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return "apple";
  return /Android/.test(userAgent) ? "android" : "laptop";
}
