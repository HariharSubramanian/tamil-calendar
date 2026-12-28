// The reminders of "npm run try", counted from today.
import { buildOccurrences } from "../../src/utils/buildOccurrences.js";

// It belongs to nobody: 07700 900... is kept free for films and tests in the United
// Kingdom. The buttons will be pressed, so never put a real number here.
const NOBODY = "+447700900123";

const wish = (text, more) => ({
  wish: { by: "whatsapp", phone: null, text, ...more },
});

export function sampleReminders(today) {
  const [year, month, day] = [today.getFullYear(), today.getMonth(), today.getDate()];
  const onDay = (date) => ({
    type: "dob",
    occasion: "birthday",
    year: null,
    day: date.getDate(),
    month: date.getMonth() + 1,
  });
  return [
    {
      ...onDay(new Date(year, month, day + 1)),
      label: "Appa",
      alertMessage: "Order a cake",
      ...wish("இனிய பிறந்தநாள் வாழ்த்துகள் அப்பா!\nHappy birthday Appa! 🎂"),
    },
    {
      ...onDay(new Date(year, month, day)),
      label: "Amma",
      alertMessage: "Amma's birthday!",
      ...wish("இனிய பிறந்தநாள் வாழ்த்துகள் அம்மா! 🎂", { by: "sms", phone: NOBODY }),
    },
    {
      ...onDay(new Date(year, month, day - 2)),
      occasion: "anniversary",
      year: 2015,
      label: "Priya & Karthik",
      alertMessage: "Priya & Karthik's anniversary!",
      ...wish("Happy anniversary, Priya & Karthik! 💐"),
    },
    {
      ...onDay(new Date(year, month + 1, 15)),
      label: "Meena",
      alertMessage: "Meena's birthday!",
      wish: null,
    },
    {
      type: "tamil",
      label: "Paati",
      tamilMonth: "Aani",
      tamilStar: "Visakam",
      starRepeat: "second",
      alertMessage: "Paati's star birthday!",
      wish: null,
    },
  ].map((reminder) => ({
    ...reminder,
    emailMe: true,
    occurrences: buildOccurrences(reminder, 5, today),
  }));
}
