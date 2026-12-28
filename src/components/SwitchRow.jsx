// ===========================================================================
// src/components/SwitchRow.jsx
// An on/off setting. The whole row is one button, so it is easy to tap, and the
// Space and Enter keys work. "On" or "Off" is written out as well as coloured.
// `inBox`: it is the top of a box that has the border.
// ===========================================================================

import { useId } from "react";
import { COLORS } from "../theme/colors";

export default function SwitchRow({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  inBox = false,
}) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={`${id}-label`}
      aria-describedby={description ? `${id}-description` : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      style={{
        width: "100%",
        minHeight: "44px",
        border: inBox ? "none" : `1px solid ${COLORS.borderForm}`,
        borderRadius: "10px",
        padding: "14px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: "12px",
        background: "none",
        textAlign: "left",
        cursor: disabled ? "default" : "pointer",
      }}
    >
      <span style={{ flex: 1 }}>
        <span
          id={`${id}-label`}
          style={{ display: "block", fontSize: "15px", fontWeight: 500 }}
        >
          {label}
        </span>
        {description && (
          <span
            id={`${id}-description`}
            style={{
              display: "block",
              fontSize: "13px",
              color: COLORS.textMuted,
              marginTop: "3px",
              overflowWrap: "anywhere", // a long email address
            }}
          >
            {description}
          </span>
        )}
      </span>

      <span
        aria-hidden="true"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <span
          style={{
            width: "24px",
            textAlign: "right",
            fontSize: "13px",
            fontWeight: 600,
            color: checked ? COLORS.link : COLORS.textMuted,
          }}
        >
          {checked ? "On" : "Off"}
        </span>
        <span
          style={{
            width: "48px",
            height: "28px",
            flexShrink: 0,
            borderRadius: "999px",
            background: checked ? COLORS.primaryFill : COLORS.switchOff,
            position: "relative",
            transition: "background 0.15s",
          }}
        >
          <span
            style={{
              position: "absolute",
              top: "3px",
              left: checked ? "23px" : "3px",
              width: "22px",
              height: "22px",
              borderRadius: "50%",
              background: COLORS.knob,
              transition: "left 0.15s",
            }}
          />
        </span>
      </span>
    </button>
  );
}
