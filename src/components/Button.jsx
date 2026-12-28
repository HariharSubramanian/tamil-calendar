// Every ordinary button. With `to` it is a real link that looks the same.
import { Link } from "react-router-dom";
import { COLORS } from "../theme/colors";

const KINDS = {
  main: {
    background: COLORS.primaryFill,
    color: COLORS.onFill,
    borderColor: COLORS.primaryFill,
  },
  plain: {
    background: COLORS.card,
    color: COLORS.text,
    borderColor: COLORS.borderForm,
  },
  danger: {
    background: COLORS.card,
    color: COLORS.dangerText,
    borderColor: COLORS.dangerText,
  },
  dangerFilled: {
    background: COLORS.dangerFill,
    color: COLORS.onFill,
    borderColor: COLORS.dangerFill,
  },
};

export default function Button({ kind = "plain", to, style, ...rest }) {
  const look = { className: "button", style: { ...KINDS[kind], ...style } };
  return to ? (
    <Link to={to} {...look} {...rest} />
  ) : (
    <button type="button" {...look} {...rest} />
  );
}
