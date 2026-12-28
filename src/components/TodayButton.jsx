// "Today" on the calendar, with a small calendar showing today's number. A screen
// reader reads only the word. src/index.css hides the picture on very narrow screens.
import Button from "./Button";
import { COLORS } from "../theme/colors";

export default function TodayButton({ number, onClick }) {
  return (
    <Button
      onClick={onClick}
      style={{ color: COLORS.primaryText, whiteSpace: "nowrap" }}
    >
      <svg
        width="22"
        height="23"
        viewBox="0 0 22 23"
        aria-hidden="true"
        className="today-picture"
        style={{ flex: "none" }}
      >
        <rect
          x="0.8"
          y="0.8"
          width="20.4"
          height="21.4"
          rx="4.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path d="M0 5a5 5 0 0 1 5-5h12a5 5 0 0 1 5 5z" fill="currentColor" />
        <text
          x="11"
          y="17.2"
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill="currentColor"
        >
          {number}
        </text>
      </svg>
      Today
    </Button>
  );
}
