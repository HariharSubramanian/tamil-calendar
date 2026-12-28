import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase/config";
import { upsertUserProfile } from "../firebase/userProfile";
import { forgetAllDrafts } from "../utils/wishDraft";
import LoadingScreen from "../components/LoadingScreen";

const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accountDeleted, setAccountDeleted] = useState(false);
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);

      // Fire-and-forget: create or refresh the users/{uid} profile document.
      // Deliberately NOT awaited — the app must render immediately on sign-in,
      // and a slow or failed Firestore write should never block the UI.
      if (u) {
        setAccountDeleted(false);
        upsertUserProfile(u).catch((err) =>
          console.error("upsertUserProfile failed:", err),
        );
      } else forgetAllDrafts();
    });
    return () => unsub();
  }, []);
  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        accountDeleted, // the sign-in page says so, until somebody signs in
        showAccountDeleted: () => setAccountDeleted(true),
      }}
    >
      {loading ? <LoadingScreen /> : children}
    </AuthContext.Provider>
  );
}
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be inside AuthProvider");
  return ctx;
}
