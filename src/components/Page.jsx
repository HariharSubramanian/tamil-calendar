// The middle of every page. `wide` uses the whole laptop layout; without it a page
// stays narrow and centred. The widths are in src/index.css.
import { COLORS } from "../theme/colors";

export default function Page({ wide = false, children }) {
  return (
    <main
      className={wide ? "page page-wide" : "page"}
      style={{ color: COLORS.text }}
    >
      {children}
    </main>
  );
}
