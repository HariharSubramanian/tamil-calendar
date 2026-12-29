// ===========================================================================
// src/utils/phoneNumber.js
// LOGIC ONLY — turns what somebody typed into one phone number, such as
// "+919876543210". The link that opens WhatsApp or SMS needs exactly this form.
// ===========================================================================

// Spaces, dashes, dots, brackets, and hidden characters. Numbers copied from a
// phone's contacts often have hidden ones around them. Round brackets go last,
// because "(0)" means something.
const IGNORED = /[\s.[\]{}\u2212\p{Dash_Punctuation}\p{Cf}\p{Cc}]/gu;
const ROUND_BRACKETS = /[()]/g;

// "+44 (0)7700 900123": the 0 is only for calls inside that country. It counts only
// straight after the country's code. INDIAN looks after the 0 of Indian numbers.
const INSIDE_ZERO = /^\(?(?:\+|00)\(?(?!91)(\d{1,3})\)?\(0\)/;

const INDIAN = /^(?:\+910?|91|0)?([6-9]\d{9})$/;
// No country code starts with 0. India is left out, because its numbers have only
// one right length: "+91 98765 4321" is a mistake, not another country.
const OTHER_COUNTRY = /^\+(?!0|91)\d{8,15}$/;

const withoutBrackets = (text) =>
  text.replace(ROUND_BRACKETS, "").replace(/^00/, "+");

// The number as "+" and digits, null for an empty box, or undefined for a mistake.
export function readPhone(typed) {
  const cleaned = typed.replace(IGNORED, "");
  const text = withoutBrackets(cleaned);
  if (!text) return null;
  const indian = text.match(INDIAN);
  if (indian) return `+91${indian[1]}`;
  // Leaving out the 0 never makes a number right that was wrong with it.
  if (!OTHER_COUNTRY.test(text)) return undefined;
  const phone = withoutBrackets(cleaned.replace(INSIDE_ZERO, "+$1"));
  return OTHER_COUNTRY.test(phone) ? phone : undefined;
}

// Whether `phone` has other digits than what was typed: a country code was added, or
// a 0 left out. Spaces and dashes make no difference.
export const isChanged = (phone, typed) =>
  typed.replace(/[^\d+]/g, "") !== phone;

// "+919876543210" -> "+91 98765 43210". Other countries group their digits in many
// ways, so theirs stay together.
export function showPhone(phone) {
  return phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
}
