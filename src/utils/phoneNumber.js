// ===========================================================================
// src/utils/phoneNumber.js
// LOGIC ONLY — turns what somebody typed into one phone number, such as
// "+919876543210". The link that opens WhatsApp or SMS needs exactly this form.
// ===========================================================================

// Spaces, dashes, dots, brackets, and hidden characters. Numbers copied from a
// phone's contacts often have hidden ones around them.
const IGNORED = /[\s.()[\]{}\u2212\p{Dash_Punctuation}\p{Cf}\p{Cc}]/gu;

const INDIAN = /^(?:\+91|91|0)?([6-9]\d{9})$/;
// No country code starts with 0. India is left out, because its numbers have only
// one right length: "+91 98765 4321" is a mistake, not another country.
const OTHER_COUNTRY = /^\+(?!0|91)\d{8,15}$/;

// The number as "+" and digits, null for an empty box, or undefined for a mistake.
export function readPhone(typed) {
  const text = typed.replace(IGNORED, "").replace(/^00/, "+");
  if (!text) return null;
  const indian = text.match(INDIAN);
  if (indian) return `+91${indian[1]}`;
  return OTHER_COUNTRY.test(text) ? text : undefined;
}

// "+919876543210" -> "+91 98765 43210". Other countries group their digits in many
// ways, so theirs stay together.
export function showPhone(phone) {
  return phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
}
