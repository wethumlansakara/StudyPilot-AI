import { useState } from "react";
import { m, useReducedMotion } from "framer-motion";

import { seenNumbers } from "../../lib/seenNumbers";
import AnimatedNumber from "./AnimatedNumber";
import { scoreTone } from "./helpers";

const TONES = {
  great: "#10b981",
  okay: "#fbbf24",
  low: "#f43f5e",
  none: "#2257f0",
};

// Animated score ring with a counting percentage in the middle,
// coloured by how good the score is. With an `id` it only moves when the
// score has changed since it was last shown.
function ScoreRing({ value, id, size = 180, stroke = 12, duration = 0.7, label, sublabel }) {
  const still = useReducedMotion();
  const [from] = useState(() => seenNumbers.get(id) ?? 0);

  const percent = value === null || value === undefined
    ? null
    : Math.min(100, Math.max(0, Number(value)));

  const color = TONES[scoreTone(percent)];
  const radius = 50 - stroke / 2;

  return (
    <div
      className="relative"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label || "Score"}: ${percent !== null ? `${Math.round(percent)}%` : "not graded"}`}
    >
      <svg viewBox="0 0 100 100" className="relative h-full w-full -rotate-90">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="stroke-foreground/10"
        />

        {percent !== null && percent > 0 && (
          <m.circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            initial={still ? false : { pathLength: from / 100 }}
            animate={{ pathLength: percent / 100 }}
            transition={{ duration: still ? 0 : duration, ease: [0.22, 1, 0.36, 1] }}
          />
        )}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display font-bold text-foreground" style={{ fontSize: size * 0.22 }}>
          {percent !== null ? <AnimatedNumber id={id} value={percent} suffix="%" duration={duration} /> : "—"}
        </span>

        {sublabel && (
          <span className="mt-0.5 text-xs font-medium text-muted-foreground">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}

export default ScoreRing;
