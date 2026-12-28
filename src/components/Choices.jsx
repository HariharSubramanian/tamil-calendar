// A heading for a row of "pick one" buttons.
import { useId } from "react";
import { formLabel } from "../theme/formStyles";

export default function Choices({ text, children }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <div id={id} style={formLabel}>
        {text}
      </div>
      <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
        {children}
      </div>
    </div>
  );
}
