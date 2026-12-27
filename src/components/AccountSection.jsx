// ===========================================================================
// src/components/AccountSection.jsx
// The bottom of Settings: the privacy page and "Delete my account".
//
// Steps: closed → warning → signingIn → deleting → signed out. A wrong account or
// a closed Google window goes back to the warning. A failure while deleting goes
// to "failed", where Try again carries on without the Google window.
// ===========================================================================

import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { confirmWithGoogle } from "../firebase/confirmWithGoogle";
import { deleteAccount, isAlreadyDeleted } from "../firebase/deleteAccount";
import { COLORS } from "../theme/colors";

const button = {
  minHeight: "44px",
  fontSize: "14px",
  fontWeight: 600,
  borderRadius: "10px",
  padding: "10px 16px",
  cursor: "pointer",
};
const filledBlue = {
  ...button,
  background: COLORS.primary,
  color: COLORS.white,
  border: `1px solid ${COLORS.primary}`,
};
const redOutline = {
  ...button,
  background: COLORS.white,
  color: COLORS.danger,
  border: `1px solid ${COLORS.danger}`,
};

// `nothingDeleted` is false once a deletion has started and failed partway.
function signInMessage(code, email, nothingDeleted) {
  const so = nothingDeleted ? " Nothing was deleted." : "";
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "";
    case "auth/user-mismatch":
      return `That is a different Google account.${so} Please choose ${email}.`;
    case "auth/popup-blocked":
      return `Your browser blocked the Google window.${so} Please allow pop-ups and try again.`;
    default:
      return `Could not sign in.${so} Please check your connection and try again.`;
  }
}

export default function AccountSection() {
  const { user, showAccountDeleted } = useAuth();
  const [step, setStep] = useState("closed");
  const [message, setMessage] = useState("");
  const [started, setStarted] = useState(false);
  const dialog = useRef(null);
  const attempt = useRef(0);

  const isOpen = step !== "closed";
  const isDeleting = step === "deleting";

  useEffect(() => {
    if (isOpen && !dialog.current.open) dialog.current.showModal();
    if (!isOpen && dialog.current.open) dialog.current.close();
  }, [isOpen, step]);

  function close() {
    attempt.current++; // a Google window still open no longer counts
    setStep("closed");
    setMessage("");
  }

  async function signInAndDelete() {
    const confirmed = confirmWithGoogle(user); // must be first, see that file
    const thisAttempt = ++attempt.current;
    setStep("signingIn");
    setMessage("");
    try {
      await confirmed;
    } catch (e) {
      if (thisAttempt !== attempt.current) return;
      if (await isAlreadyDeleted(user)) {
        showAccountDeleted();
        return;
      }
      setStep("warning");
      setMessage(signInMessage(e.code, user.email, !started));
      return;
    }
    if (thisAttempt === attempt.current) await finishDeleting();
  }

  async function finishDeleting() {
    setStep("deleting");
    setMessage("");
    setStarted(true);
    try {
      await deleteAccount(user);
      showAccountDeleted();
    } catch (e) {
      console.error(e);
      if (e.code === "auth/requires-recent-login") {
        setStep("warning");
        setMessage("To finish deleting, please sign in with Google again.");
      } else {
        setStep("failed");
        setMessage(
          "Could not finish deleting. Please check your connection and try again.",
        );
      }
    }
  }

  return (
    <div
      style={{
        maxWidth: "480px",
        margin: "0 auto",
        padding: "0 16px 24px",
        fontFamily: "Noto Sans Tamil, system-ui, sans-serif",
      }}
    >
      <div
        style={{
          borderTop: `1px solid ${COLORS.border}`,
          marginTop: "24px",
          paddingTop: "16px",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          gap: "12px",
        }}
      >
        <Link
          to="/privacy"
          style={{
            fontSize: "14px",
            color: COLORS.primaryDark,
            textDecoration: "underline",
            padding: "10px 0",
          }}
        >
          Your privacy
        </Link>
        <button onClick={() => setStep("warning")} style={redOutline}>
          Delete my account
        </button>
      </div>

      <dialog
        ref={dialog}
        aria-labelledby="delete-account-title"
        className="backdrop:bg-black/50"
        onCancel={(e) => {
          e.preventDefault(); // the Esc key
          if (!isDeleting) close();
        }}
        onClose={() => {
          // Chrome closes it anyway when Esc is pressed twice.
          if (isDeleting) dialog.current.showModal();
          else if (isOpen) close();
        }}
        style={{
          margin: "auto",
          width: "calc(100% - 32px)",
          maxWidth: "420px",
          border: "none",
          borderRadius: "14px",
          padding: "20px",
          color: COLORS.text,
          fontSize: "14px",
          lineHeight: 1.5,
        }}
      >
        <h2
          id="delete-account-title"
          style={{ fontSize: "17px", fontWeight: 600, marginBottom: "8px" }}
        >
          Delete your account?
        </h2>
        {step !== "failed" && (
          <p style={{ overflowWrap: "anywhere" }}>
            This deletes the account {user?.email} and all your reminders.
            Reminder emails will stop. This can’t be undone. Note down any dates
            you need first. To confirm, sign in with Google again.
          </p>
        )}
        {message && (
          <p
            role="alert"
            style={{
              color: COLORS.danger,
              marginTop: "10px",
              overflowWrap: "anywhere",
            }}
          >
            {message}
          </p>
        )}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "10px",
            marginTop: "18px",
          }}
        >
          {isDeleting ? (
            <p role="status" style={{ color: COLORS.textMuted }}>
              Deleting… Please keep this page open.
            </p>
          ) : (
            <>
              <button onClick={close} style={filledBlue}>
                {step === "failed" ? "Close" : "Cancel"}
              </button>
              {step === "failed" ? (
                <button onClick={finishDeleting} style={redOutline}>
                  Try again
                </button>
              ) : (
                <button onClick={signInAndDelete} style={redOutline}>
                  Sign in and delete
                </button>
              )}
            </>
          )}
        </div>
        {step === "signingIn" && (
          <p
            role="status"
            style={{ color: COLORS.textMuted, marginTop: "10px" }}
          >
            Waiting for the Google window…
          </p>
        )}
      </dialog>
    </div>
  );
}
