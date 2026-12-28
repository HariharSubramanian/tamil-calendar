// ===========================================================================
// src/components/TodaySheet.jsx
// The picture on the home page: a calendar sheet with today's real date, and a card
// with an example birthday. Only to look at. A screen reader hears one sentence for
// each. The sizes are in src/index.css.
// ===========================================================================

import { useToday } from "../hooks/useToday";
import { DAYS_EN, MONTHS_EN, fullDate } from "../utils/fullDate";
import { toIso } from "../utils/reminderDates";
import { tamilDay } from "../utils/tamilDay";
import CakeIcon from "./CakeIcon";
import { COLORS } from "../theme/colors";

// Nothing if it can't be worked out: the page must work without it.
function tamilDayOrNothing(iso) {
  try {
    return tamilDay(iso);
  } catch (e) {
    console.error(e);
    return null;
  }
}

const sheet = {
  background: COLORS.todaySheet,
  border: `1px solid ${COLORS.todaySheetEdge}`,
};

export default function TodaySheet() {
  const today = useToday();
  const tamil = tamilDayOrNothing(toIso(today));
  const spoken = [fullDate(today), tamil?.inEnglish].filter(Boolean).join(", ");

  return (
    <div className="today">
      <div className="today-sheets">
        <div
          className="today-sheet-behind"
          aria-hidden="true"
          style={{ ...sheet, boxShadow: `0 2px 8px ${COLORS.shadowSoft}` }}
        />
        <div
          className="today-sheet"
          role="img"
          aria-label={`Today is ${spoken}.`}
          style={{ ...sheet, boxShadow: `0 8px 24px ${COLORS.shadow}` }}
        >
          <span className="today-ring" style={{ background: COLORS.heading }} />
          <span className="today-ring" style={{ background: COLORS.heading }} />
          <div
            className="today-month"
            style={{ background: COLORS.primaryFill, color: COLORS.onFill }}
          >
            {MONTHS_EN[today.getMonth()]} {today.getFullYear()}
          </div>
          <div className="today-weekday" style={{ color: COLORS.textMuted }}>
            {DAYS_EN[today.getDay()]}
          </div>
          <div className="today-number">{today.getDate()}</div>
          {tamil && (
            <div lang="ta">
              <div className="today-tamil" style={{ color: COLORS.heading }}>
                {tamil.date}
              </div>
              <div className="today-star" style={{ color: COLORS.textMuted }}>
                {tamil.star} நட்சத்திரம்
              </div>
            </div>
          )}
        </div>
      </div>
      <div
        className="today-card"
        role="img"
        aria-label="An example: Amma’s birthday."
        style={{
          background: COLORS.todayCard,
          border: `1px solid ${COLORS.todayCardEdge}`,
          boxShadow: `0 4px 14px ${COLORS.shadow}`,
        }}
      >
        <span
          className="today-card-icon"
          style={{ background: COLORS.tint, color: COLORS.tintText }}
        >
          <CakeIcon size={20} />
        </span>
        <div>
          <div lang="ta" className="today-card-title">
            அம்மாவின் பிறந்தநாள்
          </div>
          <div className="today-card-note" style={{ color: COLORS.textMuted }}>
            Example · Amma’s birthday
          </div>
        </div>
      </div>
    </div>
  );
}
