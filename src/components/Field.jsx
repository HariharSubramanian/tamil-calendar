import { useId } from "react";
import { formLabel } from "../theme/formStyles";

// A label linked to its box: `children` receives the id the box must have.
export default function Field({ text, style, children }) {
  const id = useId();
  return (
    <div style={style}>
      <label htmlFor={id} style={formLabel}>
        {text}
      </label>
      {children(id)}
    </div>
  );
}
