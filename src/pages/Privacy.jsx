// ===========================================================================
// src/pages/Privacy.jsx
// What the app saves and who can see it, in English and Tamil. Opens without
// signing in. Change both languages together, and only when it stays true.
// ===========================================================================

import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { COLORS } from "../theme/colors";

const ENGLISH = {
  title: "Your privacy",
  parts: [
    [
      "What we save",
      "Your name, email address and photo link from Google, your time zone and email choices, and what you type into your reminders.",
    ],
    [
      "Emails",
      "They contain the reminder’s name, its occasion or Tamil month and star, and your message. A company called Brevo delivers them. We clear our copies after about a month.",
    ],
    [
      "Who can see it",
      "Other users can’t open your reminders. Hari, who runs Ninaivootal, could technically see them. Google stores the data encrypted. We show no ads and never sell your data.",
    ],
    [
      "Deleting",
      "Use “Delete my account” in Settings. Email copies can stay for about a month longer, and backups for up to two weeks. Google may take up to 180 days to clear its sign-in records. Emails in your inbox stay until you delete them.",
    ],
  ],
};

const TAMIL = {
  title: "உங்கள் தனியுரிமை",
  parts: [
    [
      "நாங்கள் சேமிப்பவை",
      "Google-இலிருந்து உங்கள் பெயர், மின்னஞ்சல் முகவரி, புகைப்பட இணைப்பு; உங்கள் நேர மண்டலம், மின்னஞ்சல் விருப்பங்கள், மற்றும் நினைவூட்டல்களில் நீங்கள் எழுதுபவை.",
    ],
    [
      "மின்னஞ்சல்கள்",
      "அவற்றில் நினைவூட்டலின் பெயர், அது பிறந்தநாளா, ஆண்டுவிழாவா என்பது அல்லது தமிழ் மாதமும் நட்சத்திரமும், மற்றும் உங்கள் செய்தி இருக்கும். Brevo என்ற நிறுவனம் அவற்றை அனுப்புகிறது. எங்களிடம் உள்ள நகல்களைச் சுமார் ஒரு மாதத்திற்குப் பிறகு அழித்துவிடுவோம்.",
    ],
    [
      "யார் பார்க்க முடியும்",
      "மற்ற பயனர்களால் உங்கள் நினைவூட்டல்களைத் திறக்க முடியாது. Ninaivootal செயலியை நடத்தும் ஹரியால், தொழில்நுட்ப ரீதியாக அவற்றைப் பார்க்க முடியும். Google உங்கள் தகவல்களைக் குறியாக்கம் செய்து பாதுகாப்பாகச் சேமிக்கிறது. நாங்கள் விளம்பரங்கள் காட்டுவதில்லை. உங்கள் தகவல்களை ஒருபோதும் விற்பதில்லை.",
    ],
    [
      "அழித்தல்",
      "அமைப்புகள் (Settings) பக்கத்தில் “Delete my account” என்பதைப் பயன்படுத்துங்கள். கணக்கை அழித்த பிறகும், மின்னஞ்சல் நகல்கள் சுமார் ஒரு மாதமும், காப்புப் பிரதிகள் அதிகபட்சம் இரண்டு வாரங்களும் இருக்கலாம். Google தனது உள்நுழைவுப் பதிவுகளை அழிக்க 180 நாட்கள் வரை ஆகலாம். உங்கள் இன்பாக்ஸில் உள்ள மின்னஞ்சல்கள், நீங்கள் அழிக்கும் வரை இருக்கும்.",
    ],
  ],
};

function Text({ title, parts, as: Title }) {
  return (
    <>
      <Title
        style={{ fontSize: "20px", fontWeight: 600, color: COLORS.navy }}
      >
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
          {body}
        </p>
      ))}
    </>
  );
}

export default function Privacy() {
  const { user } = useAuth();
  return (
    <main
      style={{
        maxWidth: "480px",
        margin: "0 auto",
        padding: "16px 16px 40px",
        color: COLORS.text,
        fontFamily: "Noto Sans Tamil, system-ui, sans-serif",
      }}
    >
      <Link
        to={user ? "/settings" : "/"}
        style={{
          display: "inline-block",
          fontSize: "14px",
          border: "1px solid #ddd",
          borderRadius: "8px",
          padding: "10px 14px",
          marginBottom: "16px",
        }}
      >
        ← Back
      </Link>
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
    </main>
  );
}
