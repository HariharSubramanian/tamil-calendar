// ===========================================================================
// src/components/WishFields.jsx
// "Save a wish to send" on the form: the switch and, in the same box, how to send
// the wish, the phone number and the text. `wish` is what was typed: { by, phone,
// text }. AddReminder.jsx checks it and saves it. `notOpen` is shown instead of the boxes
// while a hidden wish is not open; it can still be switched off.
// ===========================================================================

import ChoiceButton from "./ChoiceButton";
import Choices from "./Choices";
import Field from "./Field";
import SwitchRow from "./SwitchRow";
import WishNotOpen from "./WishNotOpen";
import WishText from "./WishText";
import { COLORS } from "../theme/colors";
import { formBox, formNote, formProblem } from "../theme/formStyles";
import { isChanged, readPhone, showPhone } from "../utils/phoneNumber";

export default function WishFields({
  on,
  onSwitch,
  wish,
  onChange,
  problems,
  phoneBox,
  wishBox,
  notOpen,
}) {
  const isSms = wish.by === "sms";
  const phone = readPhone(wish.phone);
  const byButton = (value, text) => (
    <ChoiceButton
      chosen={wish.by === value}
      onClick={() => onChange({ by: value })}
    >
      {text}
    </ChoiceButton>
  );

  return (
    <div
      style={{
        marginTop: "16px",
        border: `1px solid ${COLORS.borderForm}`,
        borderRadius: "10px",
      }}
    >
      <SwitchRow
        inBox
        label="Save a wish to send"
        description="Send it by WhatsApp or SMS. You press Send yourself."
        checked={on}
        onChange={onSwitch}
      />
      {on && notOpen && (
        <div style={{ padding: "0 12px 14px" }}>
          <WishNotOpen {...notOpen} />
        </div>
      )}
      {on && !notOpen && (
        <div style={{ padding: "0 12px 14px" }}>
          <Choices text="Send by">
            {byButton("whatsapp", "WhatsApp")}
            {byButton("sms", "SMS")}
          </Choices>

          <Field text={`Phone number (${isSms ? "required" : "optional"})`}>
            {(id) => (
              <>
                <input
                  id={id}
                  ref={phoneBox}
                  type="tel"
                  aria-invalid={Boolean(problems.phone)}
                  aria-describedby={`${id}-problem ${id}-number ${id}-notes`}
                  style={formBox}
                  value={wish.phone}
                  onChange={(e) => onChange({ phone: e.target.value })}
                />
                {problems.phone && (
                  <p id={`${id}-problem`} style={formProblem}>
                    {problems.phone}
                  </p>
                )}
                {phone && isChanged(phone, wish.phone) && (
                  <p
                    id={`${id}-number`}
                    style={{ ...formNote, color: COLORS.text, fontWeight: 600 }}
                  >
                    {showPhone(phone)}
                  </p>
                )}
                <div id={`${id}-notes`}>
                  {!isSms && (
                    <p style={formNote}>
                      Leave it blank to choose a person or a group in WhatsApp
                      each time.
                    </p>
                  )}
                  <p style={formNote}>
                    For another country, start with + and its code.
                  </p>
                </div>
              </>
            )}
          </Field>

          <WishText
            label="Your wish (required)"
            rows={3}
            placeholder="e.g. Happy birthday Amma!"
            value={wish.text}
            onChange={(text) => onChange({ text })}
            problem={problems.text}
            boxRef={wishBox}
          />
          <p style={formNote}>
            Every year, a “Send wish” button shows on your calendar from the day
            before.
          </p>
          <p style={formNote}>
            If you turn this off and save, the number and wish are deleted.
          </p>
        </div>
      )}
    </div>
  );
}
