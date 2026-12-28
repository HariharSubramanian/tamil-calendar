// ===========================================================================
// src/components/AppearanceSection.jsx
// The top of Settings: light or dark, and the effect when the month changes. Both
// are kept on this device only.
// ===========================================================================

import { useId } from "react";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { appearance } from "../theme/appearance";
import { COLORS } from "../theme/colors";
import { formBox } from "../theme/formStyles";
import { useDeviceChoice } from "../utils/deviceChoice";
import { MONTH_EFFECTS, monthEffect } from "../utils/monthEffects";
import ChoiceButton from "./ChoiceButton";
import Field from "./Field";

const APPEARANCES = [
  ["automatic", "Automatic"],
  ["light", "Light"],
  ["dark", "Dark"],
];
const note = { fontSize: "13px", color: COLORS.textMuted, marginTop: "6px" };

export default function AppearanceSection() {
  const chosen = useDeviceChoice(appearance);
  const effect = useDeviceChoice(monthEffect);
  const lessMotion = useReducedMotion();
  const id = useId();
  return (
    <section style={{ marginBottom: "24px" }}>
      <h3 id={`${id}-title`} style={{ fontSize: "15px", fontWeight: 600 }}>
        Appearance
      </h3>
      <div
        role="group"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-note`}
        style={{ display: "flex", gap: "8px", marginTop: "8px" }}
      >
        {APPEARANCES.map(([value, name]) => (
          <ChoiceButton
            key={value}
            chosen={chosen === value}
            onClick={() => appearance.set(value)}
          >
            {name}
          </ChoiceButton>
        ))}
      </div>
      <p id={`${id}-note`} style={note}>
        Automatic follows your phone or laptop. This choice is only for this
        device.
      </p>

      <Field text="When the month changes">
        {(boxId) => (
          <select
            id={boxId}
            aria-describedby={lessMotion ? `${id}-motion` : undefined}
            style={formBox}
            value={effect}
            onChange={(e) => monthEffect.set(e.target.value)}
          >
            {Object.entries(MONTH_EFFECTS).map(([value, { name }]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        )}
      </Field>
      {lessMotion && (
        <p id={`${id}-motion`} style={note}>
          Your device is set to reduce motion, so no effect is shown.
        </p>
      )}
    </section>
  );
}
