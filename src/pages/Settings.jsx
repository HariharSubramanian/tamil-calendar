// ===========================================================================
// src/pages/Settings.jsx
// How the app looks on this device. Then the main email switch, which the daily
// email function reads to decide who gets an email, and the reminders whose own
// switch is off; that is changed on each reminder. At the bottom, "Sign out", privacy
// and "Delete my account", which are there even when the rest is loading or could not
// be loaded.
// ===========================================================================

import { useState, useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import { listReminders } from "../firebase/reminders";
import { getUserProfile, setNotifyByEmail } from "../firebase/userProfile";
import SignOutButton from "../components/SignOutButton";
import LoadingScreen from "../components/LoadingScreen";
import LoadError from "../components/LoadError";
import SwitchRow from "../components/SwitchRow";
import AccountSection from "../components/AccountSection";
import AppearanceSection from "../components/AppearanceSection";
import Page from "../components/Page";
import { COLORS } from "../theme/colors";

export default function Settings() {
  return (
    <Page>
      <h2 style={{ fontSize: "20px", fontWeight: 600, marginBottom: "16px" }}>
        Settings
      </h2>
      <AppearanceSection />
      <EmailSettings />
      <div style={{ marginTop: "28px" }}>
        <SignOutButton />
      </div>
      <AccountSection />
    </Page>
  );
}

function EmailSettings() {
  const { user } = useAuth();
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [emailOff, setEmailOff] = useState(null); // null until loaded
  const [listFailed, setListFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    getUserProfile(user.uid)
      .then((p) => {
        // A missing profile shouldn't happen (AuthContext creates one on
        // sign-in) but default to the same value upsert would have written.
        setEnabled(p?.notifyByEmail !== false);
      })
      .catch((e) => {
        console.error(e);
        setLoadFailed(true);
      })
      .finally(() => setLoading(false));
  }, [user]);

  // Loaded apart from the main switch, which must work even if this fails.
  useEffect(() => {
    if (!user) return;
    listReminders(user.uid)
      .then((all) => setEmailOff(all.filter((r) => r.emailMe === false)))
      .catch((e) => {
        console.error(e);
        setListFailed(true);
      });
  }, [user]);

  async function toggle(next) {
    setEnabled(next); // optimistic — the switch responds immediately
    setSaving(true);
    setError("");
    try {
      await setNotifyByEmail(user.uid, next);
    } catch (e) {
      console.error(e);
      setEnabled(!next); // roll back so the UI never lies about what's saved
      setError("Could not save. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingScreen message="Loading settings…" />;
  // Without the saved value, showing the switch would mean guessing On or Off.
  if (loadFailed) {
    return <LoadError message="Could not load your settings." />;
  }

  return (
    <>
      <SwitchRow
        label="Email reminders"
        description={`One morning email with anything happening that day and the early reminders you chose, sent to ${user?.email}.`}
        checked={enabled}
        onChange={toggle}
        disabled={saving}
      />

      {error && (
        <p
          style={{ color: COLORS.dangerText, fontSize: "13px", marginTop: "10px" }}
        >
          {error}
        </p>
      )}

      <p
        style={{ fontSize: "13px", color: COLORS.textMuted, marginTop: "14px" }}
      >
        Turning this off stops all reminder emails. Your reminders and the
        in-app calendar are unaffected.
      </p>

      <h3 style={{ fontSize: "15px", fontWeight: 600, marginTop: "24px" }}>
        Reminders with email off
      </h3>
      {listFailed ? (
        <p
          role="alert"
          style={{ color: COLORS.dangerText, fontSize: "13px", marginTop: "6px" }}
        >
          Could not load this list. Please check your connection and try again.
        </p>
      ) : (
        <>
          {emailOff?.length > 0 && (
            <ul style={{ marginTop: "6px" }}>
              {emailOff.map((r) => (
                <li
                  key={r.id}
                  className="user-text"
                  style={{
                    fontSize: "14px",
                    padding: "10px 0",
                    borderBottom: `1px solid ${COLORS.borderSoft}`,
                  }}
                >
                  {r.label}
                </li>
              ))}
            </ul>
          )}
          <p
            style={{
              fontSize: "13px",
              color: COLORS.textMuted,
              marginTop: "6px",
            }}
          >
            {emailOff === null
              ? "Loading…"
              : emailOff.length === 0
                ? "None. To turn email off for one reminder, edit that reminder."
                : "To turn email back on for one of these, edit that reminder."}
          </p>
        </>
      )}
    </>
  );
}
