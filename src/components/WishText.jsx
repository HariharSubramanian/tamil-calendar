// The box for the text of a wish, on the form and on the page that sends it. Near the
// limit it shows how many characters are left.
import Field from "./Field";
import { formBox, formNote, formProblem } from "../theme/formStyles";
import { WISH_LENGTH } from "../utils/wishLinks";

const SHOW_LEFT_FROM = 100;

export default function WishText({ label, value, onChange, problem, boxRef, rows, ...rest }) {
  const left = Math.max(0, WISH_LENGTH - value.length);
  return (
    <Field text={label}>
      {(id) => (
        <>
          <textarea
            id={id}
            ref={boxRef}
            rows={rows}
            maxLength={WISH_LENGTH}
            aria-invalid={Boolean(problem)}
            aria-describedby={`${id}-problem ${id}-left`}
            className="wish-text"
            style={formBox}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            {...rest}
          />
          {problem && (
            <p id={`${id}-problem`} style={formProblem}>
              {problem}
            </p>
          )}
          {left <= SHOW_LEFT_FROM && (
            <p id={`${id}-left`} style={formNote}>
              {left} {left === 1 ? "character" : "characters"} left
            </p>
          )}
        </>
      )}
    </Field>
  );
}
