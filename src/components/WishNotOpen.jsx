// In place of a hidden wish that is not open yet, on the form and on the page that sends
// it. "Try again" doesn't load the page again, because what was typed would be lost.
import Button from "./Button";
import { formNote, formProblem } from "../theme/formStyles";

export default function WishNotOpen({ failed, onTryAgain }) {
  if (!failed) {
    return (
      <p role="status" style={{ ...formNote, fontSize: "14px" }}>
        Loading your wish…
      </p>
    );
  }
  return (
    <>
      <p
        role="alert"
        style={{ ...formProblem, fontSize: "14px", marginBottom: "10px" }}
      >
        Could not open your wish. Please check your connection and try again.
      </p>
      <Button onClick={onTryAgain}>Try again</Button>
    </>
  );
}
