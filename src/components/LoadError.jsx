// ===========================================================================
// src/components/LoadError.jsx
// Shown instead of a page whose saved data could not be loaded, so nobody edits
// or trusts values that aren't really theirs. `onClose` adds a Close button, for
// the form, where phones have no menu.
// ===========================================================================

import Button from "./Button";
import { COLORS } from "../theme/colors";

export default function LoadError({ message, onClose }) {
  return (
    <>
      {onClose && <Button onClick={onClose}>✕ Close</Button>}
      <p
        role="alert"
        style={{ color: COLORS.dangerText, fontSize: "14px", margin: "12px 0" }}
      >
        {message} Nothing has been changed.
      </p>
      <Button kind="main" onClick={() => window.location.reload()}>
        ↻ Try again
      </Button>
    </>
  );
}
