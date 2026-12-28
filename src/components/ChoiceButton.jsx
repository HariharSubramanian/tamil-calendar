// One button in a "pick one" row. `disabled`: this choice can't change any more.
import { COLORS } from "../theme/colors";

export default function ChoiceButton({
  chosen,
  onClick,
  color = COLORS.tintText,
  background = COLORS.tint,
  disabled = false,
  children,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={chosen}
      disabled={disabled}
      style={{
        flex: 1,
        minHeight: "46px",
        padding: "8px",
        fontSize: "14px",
        fontWeight: 500,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled && !chosen ? 0.5 : 1,
        border: chosen
          ? `2px solid ${color}`
          : `1px solid ${COLORS.borderForm}`,
        background: chosen ? background : COLORS.card,
        color: chosen ? color : COLORS.textMuted,
        borderRadius: "8px",
      }}
    >
      {children}
    </button>
  );
}
