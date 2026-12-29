// A short note on light blue.
import { COLORS } from "../theme/colors";

export default function Note({ children }) {
  return (
    <p
      style={{
        marginTop: "14px",
        padding: "10px 14px",
        borderRadius: "10px",
        background: COLORS.tint,
        color: COLORS.tintText,
        fontSize: "15px",
      }}
    >
      {children}
    </p>
  );
}
