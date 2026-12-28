// The look of boxes and labels on the form and in Settings.
import { COLORS } from "./colors";

export const formBox = {
  width: "100%",
  minHeight: "46px",
  padding: "10px 12px",
  fontSize: "16px", // an iPhone zooms in on anything smaller
  borderRadius: "8px",
  border: `1px solid ${COLORS.borderForm}`,
  background: COLORS.card,
  marginTop: "4px",
};

export const formLabel = {
  fontSize: "14px",
  fontWeight: 500,
  color: COLORS.formLabel,
  marginTop: "12px",
  display: "block",
};
