// Every ordinary button. With `to` it is a real link that looks the same.
import { Link } from "react-router-dom";
import { COLORS } from "../theme/colors";

const KINDS = {
  main: {
    background: COLORS.primary,
    color: COLORS.white,
    borderColor: COLORS.primary,
  },
  plain: {
    background: COLORS.white,
    color: COLORS.text,
    borderColor: COLORS.borderForm,
  },
  danger: {
    background: COLORS.white,
    color: COLORS.danger,
    borderColor: COLORS.danger,
  },
  dangerFilled: {
    background: COLORS.danger,
    color: COLORS.white,
    borderColor: COLORS.danger,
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
