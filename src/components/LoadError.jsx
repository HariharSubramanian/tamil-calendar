// ===========================================================================
// src/components/LoadError.jsx
// Shown instead of a page whose saved data could not be loaded, so nobody edits
// or trusts values that aren't really theirs.
// ===========================================================================

import SignOutButton from "./SignOutButton";
import { COLORS } from "../theme/colors";

export default function LoadError({ message, onClose }) {
  return (
    <div
      style={{
        maxWidth: "480px",
        margin: "0 auto",
        padding: "16px",
        fontFamily: "Noto Sans Tamil, system-ui, sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "12px",
        }}
      >
        <button
          onClick={onClose}
          style={{
            fontSize: "14px",
            border: "1px solid #ddd",
            borderRadius: "8px",
            padding: "6px 12px",
            cursor: "pointer",
            background: "none",
          }}
        >
          ✕ Close
        </button>
        <SignOutButton />
      </div>
      <p role="alert" style={{ color: "#c00", fontSize: "14px" }}>
        {message} Nothing has been changed.
      </p>
      <button
        onClick={() => window.location.reload()}
        style={{
          fontSize: "14px",
          background: COLORS.primary,
          color: "#fff",
          border: "none",
          borderRadius: "10px",
          padding: "10px 24px",
          cursor: "pointer",
          fontWeight: 600,
        }}
      >
        ↻ Try again
      </button>
    </div>
  );
}
