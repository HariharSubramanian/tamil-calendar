// ===========================================================================
// src/pages/Privacy.jsx
// What the app saves and who can see it, in English and Tamil. Opens without
// signing in. Change both languages together, and only when it stays true.
// ===========================================================================

import { useAuth } from "../contexts/AuthContext";
import Button from "../components/Button";
import Page from "../components/Page";
import { COLORS } from "../theme/colors";

// "calender" is really how this address is spelled.
const EMAIL = "ninaivootal.tamilcalender@gmail.com";

const ENGLISH = {
  title: "Your privacy",
  parts: [
    [
      "What we save",
      "Your name, email address and photo link from Google, your time zone and email choices, what you type into your reminders, and a record of which emails were sent.",
    ],
    [
      "Emails",
      "They contain the reminder’s name, its date, its occasion or Tamil month and star, the age if you saved the year, and your note to yourself. They come on the day, and earlier if you choose. A company called Brevo delivers them and keeps its own record of them. We clear our copies after about a month.",
    ],
    [
      "Wishes",
      "If you save a wish, we keep its text and any phone number you add. We use the number only to help you send the wish. You send it yourself, by WhatsApp or SMS. When you open WhatsApp from here, it receives the wish and any number, even before you press Send. Turn the wish off and save, and both are deleted. Backups can keep them for up to two weeks.",
    ],
    [
      "Who can see it",
      "Other users can’t open your reminders. Hari, who runs Ninaivootal, could technically see them. Google stores the data encrypted. We show no ads and never sell your data.",
    ],
    [
      "Deleting",
      "Use “Delete my account” in Settings. Email copies can stay for about a month longer, and backups for up to two weeks. Google may take up to 180 days to clear its sign-in records. Emails in your inbox stay until you delete them.",
    ],
    [
      "Contact",
      `Have a question, or did someone save your number here and you want it removed? Write to ${EMAIL}.`,
    ],
  ],
};

const TAMIL = {
  title: "உங்கள் தனியுரிமை",
  parts: [
    [
      "நாங்கள் சேமிப்பவை",
      "Google-இலிருந்து உங்கள் பெயர், மின்னஞ்சல் முகவரி, புகைப்பட இணைப்பு; உங்கள் நேர மண்டலம், மின்னஞ்சல் விருப்பங்கள், மற்றும் நினைவூட்டல்களில் நீங்கள் எழுதுபவை. எந்த மின்னஞ்சல்கள் அனுப்பப்பட்டன என்ற பதிவையும் வைத்திருப்போம்.",
    ],
    [
      "மின்னஞ்சல்கள்",
      "அவற்றில் நினைவூட்டலின் பெயர், தேதி, அது பிறந்தநாளா, திருமண நாளா என்பது அல்லது தமிழ் மாதமும் நட்சத்திரமும், ஆண்டைச் சேமித்திருந்தால் வயது, மற்றும் உங்களுக்காக நீங்கள் எழுதிய குறிப்பு இருக்கும். அவை அந்த நாளில் வரும்; நீங்கள் தேர்ந்தெடுத்தால் முன்கூட்டியும் வரும். Brevo என்ற நிறுவனம் அவற்றை அனுப்புகிறது; அதன் பதிவையும் அது வைத்திருக்கும். எங்களிடம் உள்ள நகல்களைச் சுமார் ஒரு மாதத்திற்குப் பிறகு அழித்துவிடுவோம்.",
    ],
    [
      "வாழ்த்துகள்",
      "நீங்கள் ஒரு வாழ்த்தைச் சேமித்தால், அதன் செய்தியையும் நீங்கள் சேர்க்கும் தொலைபேசி எண்ணையும் வைத்திருப்போம். வாழ்த்து அனுப்ப உங்களுக்கு உதவ மட்டுமே அந்த எண்ணைப் பயன்படுத்துவோம். WhatsApp அல்லது SMS மூலம் நீங்களே அனுப்புவீர்கள். இங்கிருந்து WhatsApp-ஐத் திறந்தவுடன், நீங்கள் Send அழுத்தும் முன்பே, வாழ்த்தும் நீங்கள் சேர்த்த எண்ணும் WhatsApp-க்குச் செல்லும். வாழ்த்தை நிறுத்திச் சேமித்தால், இரண்டும் அழிக்கப்படும். காப்புப் பிரதிகளில் அதிகபட்சம் இரண்டு வாரங்கள் இருக்கலாம்.",
    ],
    [
      "யார் பார்க்க முடியும்",
      "மற்ற பயனர்களால் உங்கள் நினைவூட்டல்களைத் திறக்க முடியாது. Ninaivootal செயலியை நடத்தும் ஹரியால், தொழில்நுட்ப ரீதியாக அவற்றைப் பார்க்க முடியும். Google உங்கள் தகவல்களைக் குறியாக்கம் செய்து பாதுகாப்பாகச் சேமிக்கிறது. நாங்கள் விளம்பரங்கள் காட்டுவதில்லை. உங்கள் தகவல்களை ஒருபோதும் விற்பதில்லை.",
    ],
    [
      "அழித்தல்",
      "அமைப்புகள் (Settings) பக்கத்தில் “Delete my account” என்பதைப் பயன்படுத்துங்கள். கணக்கை அழித்த பிறகும், மின்னஞ்சல் நகல்கள் சுமார் ஒரு மாதமும், காப்புப் பிரதிகள் அதிகபட்சம் இரண்டு வாரங்களும் இருக்கலாம். Google தனது உள்நுழைவுப் பதிவுகளை அழிக்க 180 நாட்கள் வரை ஆகலாம். உங்கள் இன்பாக்ஸில் உள்ள மின்னஞ்சல்கள், நீங்கள் அழிக்கும் வரை இருக்கும்.",
    ],
    [
      "தொடர்புக்கு",
      `கேள்விகள் உள்ளதா? உங்கள் எண்ணை வேறொருவர் இங்கே சேமித்திருந்தால், அதை நீக்க வேண்டுமா? ${EMAIL} என்ற முகவரிக்கு எழுதுங்கள்.`,
    ],
  ],
};

// The address in a text becomes a link. The space above and below makes it easy to
// tap, without moving the lines apart.
function withLink(body) {
  const [before, after] = body.split(EMAIL);
  if (after === undefined) return body;
  return (
    <>
      {before}
      <a
        href={`mailto:${EMAIL}`}
        className="user-text"
        style={{
          padding: "14px 0",
          color: COLORS.link,
          textDecoration: "underline",
        }}
      >
        {EMAIL}
      </a>
      {after}
    </>
  );
}

function Text({ title, parts, as: Title }) {
  return (
    <>
      <Title style={{ fontSize: "20px", fontWeight: 600, color: COLORS.heading }}>
        {title}
      </Title>
      {parts.map(([heading, body]) => (
        <p
          key={heading}
          style={{ fontSize: "15px", lineHeight: 1.65, marginTop: "14px" }}
        >
          <strong style={{ display: "block", fontWeight: 600 }}>
            {heading}
          </strong>
          {withLink(body)}
        </p>
      ))}
    </>
  );
}

export default function Privacy() {
  const { user } = useAuth();
  return (
    <Page>
      <Button to={user ? "/settings" : "/"} style={{ marginBottom: "16px" }}>
        ← Back
      </Button>
      <Text as="h1" {...ENGLISH} />
      <section
        lang="ta"
        style={{
          borderTop: `1px solid ${COLORS.border}`,
          marginTop: "28px",
          paddingTop: "24px",
        }}
      >
        <Text as="h2" {...TAMIL} />
      </section>
    </Page>
  );
}
