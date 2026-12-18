import { m } from "framer-motion";

import AnimatedNumber from "./AnimatedNumber";
import { scoreTone } from "./helpers";

const TONES = {
  great: "#10b981",
  okay: "#fbbf24",
  low: "#f43f5e",
  none: "#2257f0",
};

// Animated score ring with a counting percentage in the middle,
// coloured by how good the score is.
function ScoreRing({ value, size = 180, stroke = 12, label, sublabel }) {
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
            initial={{ pathLength: 0 }}
            animate={{ pathLength: percent / 100 }}
            transition={{ type: "spring", stiffness: 40, damping: 15, delay: 0.15 }}
          />
        )}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display font-bold text-foreground" style={{ fontSize: size * 0.22 }}>
          {percent !== null ? <AnimatedNumber value={percent} suffix="%" /> : "—"}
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
