// ===========================================================================
// src/pages/LoginPage.jsx
// The home page: what somebody sees before signing in. The layout is in
// src/index.css, and the calendar sheet in src/components/TodaySheet.jsx.
// ===========================================================================

import { useState } from "react";
import { Link } from "react-router-dom";
import { signInWithPopup, GoogleAuthProvider } from "firebase/auth";
import { Mail, Star } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { auth } from "../firebase/config";
import CakeIcon from "../components/CakeIcon";
import TodaySheet from "../components/TodaySheet";
import { COLORS } from "../theme/colors";

const FEATURES = [
  {
    Icon: CakeIcon,
    en: "Birthdays and anniversaries",
    ta: "பிறந்தநாள், திருமண நாள்",
    more: "See the age or years each time",
  },
  {
    Icon: Star,
    en: "Tamil star birthdays",
    ta: "நட்சத்திரப் பிறந்தநாள்",
    more: "We find the English date for you",
  },
  {
    Icon: Mail,
    en: "An email that morning",
    ta: "அன்று காலையில் மின்னஞ்சல்",
    more: "So you can wish them in time",
  },
];

function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

// What to say when signing in fails. Nothing if the user stopped it.
function signInMessage(e) {
  switch (e.code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
    case "auth/user-cancelled":
      return "";
    case "auth/popup-blocked":
      return "Your browser blocked the Google window. Please allow pop-ups and try again.";
    default:
      console.error(e);
      return "Sign-in failed. Please check your connection and try again.";
  }
}

export default function LoginPage() {
  const { accountDeleted } = useAuth();
  const [error, setError] = useState("");
  const signIn = async () => {
    setError("");
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (e) {
      setError(signInMessage(e));
    }
  };

  return (
    <main
      className="home"
      style={{ background: COLORS.signInPage, color: COLORS.text }}
    >
      <div className="home-column">
        {accountDeleted && (
          <p
            role="status"
            style={{
              background: COLORS.card,
              border: `1px solid ${COLORS.primaryText}`,
              borderRadius: "12px",
              padding: "12px 14px",
              marginBottom: "20px",
              fontSize: "14px",
              lineHeight: 1.5,
            }}
          >
            Your account and reminders are deleted. If you sign in again, you
            will start with an empty account.
          </p>
        )}
        <div className="home-parts">
          <div className="home-name">
            <img
              src="/icons/icon-192.png"
              alt=""
              width="44"
              height="44"
              style={{
                borderRadius: "10px",
                boxShadow: `0 1px 3px ${COLORS.shadow}`,
              }}
            />
            <div>
              <p
                lang="ta"
                className="home-name-tamil"
                style={{ color: COLORS.heading }}
              >
                நினைவூட்டல்கள்
              </p>
              <p
                className="home-name-english"
                style={{ color: COLORS.textMuted }}
              >
                Ninaivootal
              </p>
            </div>
          </div>

          <TodaySheet />

          <div className="home-words">
            <h1 className="home-title">Never miss a birthday</h1>
            <p
              lang="ta"
              className="home-title-tamil"
              style={{ color: COLORS.heading }}
            >
              இனி எந்தப் பிறந்தநாளும் மறக்காது
            </p>
            <p className="home-purpose" style={{ color: COLORS.textMuted }}>
              Birthday, Tamil star birthday and anniversary reminders, every
              year.
            </p>
            <button
              type="button"
              className="home-button"
              onClick={signIn}
              style={{
                background: COLORS.googleFill,
                border: `1px solid ${COLORS.googleBorder}`,
                color: COLORS.googleText,
                boxShadow: `0 1px 3px ${COLORS.shadow}`,
              }}
            >
              <GoogleG />
              Sign in with Google
            </button>
            <p
              lang="ta"
              className="home-button-tamil"
              style={{ color: COLORS.textMuted }}
            >
              Google கணக்கு மூலம் உள்நுழையவும்
            </p>
            {/* Always here, so that a screen reader reads out a new message. */}
            <div role="alert">
              {error && (
                <p className="home-error" style={{ color: COLORS.signInError }}>
                  {error}
                </p>
              )}
            </div>
          </div>

          <ul
            className="home-features"
            style={{ borderColor: COLORS.border }}
          >
            {FEATURES.map(({ Icon, en, ta, more }) => (
              <li key={en} className="home-feature">
                <span
                  className="home-feature-icon"
                  style={{ background: COLORS.tint, color: COLORS.tintText }}
                >
                  <Icon size={24} strokeWidth={1.75} />
                </span>
                <div>
                  <h2 className="home-feature-title">{en}</h2>
                  <p
                    lang="ta"
                    className="home-feature-line"
                    style={{ color: COLORS.textMuted }}
                  >
                    {ta}
                  </p>
                  <p className="home-feature-line">{more}</p>
                </div>
              </li>
            ))}
          </ul>

          <Link
            to="/privacy"
            className="home-privacy"
            style={{ color: COLORS.primaryText }}
          >
            Your privacy · <span lang="ta">உங்கள் தனியுரிமை</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
