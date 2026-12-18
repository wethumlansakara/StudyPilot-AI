import { useEffect, useEffectEvent, useState } from "react";
import { Clock } from "lucide-react";

import { usePageTitle } from "../lib/usePageTitle";
import { TONE_TEXT } from "./ui/helpers";

const WARNING_SECONDS = 120;

// "4:05", or "1:04:05" above an hour
function formatClock(seconds) {
  const pad = (value) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = pad(seconds % 60);

  return hours > 0 ? `${hours}:${pad(minutes)}:${rest}` : `${minutes}:${rest}`;
}

const secondsUntil = (deadline) => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));

// Counts down to `deadline` (a Date.now() time) and calls onExpire at zero.
// It compares clocks instead of counting ticks, so a slow or sleeping tab
// shows the right time as soon as it wakes up. The time is also in the
// browser tab, in front of `title`.
function ExamTimer({ title, deadline, totalSeconds, onExpire }) {
  const [remaining, setRemaining] = useState(() => secondsUntil(deadline));
  const expire = useEffectEvent(onExpire);

  usePageTitle(`${formatClock(remaining)} left · ${title}`);

  useEffect(() => {
    function tick() {
      const seconds = secondsUntil(deadline);

      setRemaining(seconds);

      if (seconds === 0) {
        clearInterval(interval);
        expire();
      }
    }

    const interval = setInterval(tick, 250);

    return () => clearInterval(interval);
  }, [deadline]);

  const runningOut = remaining <= WARNING_SECONDS;

  return (
    <div className="sticky top-16 z-20 -mx-2 mb-6 dock rounded-b-2xl border-x border-b px-4 pb-3 pt-3">
      <div className="flex items-center gap-4">
        <span
          role="timer"
          aria-label="Time left"
          className={`flex items-center gap-2 font-display text-lg font-bold tabular-nums transition-colors ${
            runningOut ? TONE_TEXT.okay : ""
          }`}
        >
          <Clock size={18} aria-hidden="true" />
          {formatClock(remaining)}
        </span>

        <div aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-foreground/10">
          <div
            className={`h-full rounded-full transition-[width,background-color] duration-1000 ease-linear ${
              runningOut ? "bg-amber-400" : "bg-primary"
            }`}
            style={{ width: `${Math.min(100, (remaining / totalSeconds) * 100)}%` }}
          />
        </div>
      </div>

      <p role="status" className="sr-only">
        {runningOut ? "Less than two minutes left" : ""}
      </p>
    </div>
  );
}

export default ExamTimer;
