import { lazy, useRef, useState } from "react";
import { m } from "framer-motion";

import Scene3D from "../three/Scene3D";
import AnimatedNumber from "../ui/AnimatedNumber";

const MasteryOrbScene = lazy(() => import("./MasteryOrbScene"));

const RING = { cx: 50, cy: 50, r: 34, fill: "none" };

// The same orb in CSS and SVG: while the scene loads, without WebGL, or
// with reduced motion
function GlassOrb({ share }) {
  return (
    <div className="orb-flat">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id="orb-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fcd34d" />
            <stop offset="0.5" stopColor="#f59e0b" />
            <stop offset="1" stopColor="#d97706" />
          </linearGradient>
        </defs>
        <circle {...RING} strokeWidth="3.5" className="stroke-foreground/20" />
        {share > 0 && (
          <m.circle
            {...RING}
            stroke="url(#orb-gold)"
            strokeWidth="7"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: share }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          />
        )}
      </svg>
    </div>
  );
}

// Quiz mastery, 0-100 or null before the first quiz. The 3D scene is the
// backdrop of the nearest positioned parent, and lines its orb up with this
// box; the number is ordinary text on top, so it's always crisp.
function MasteryOrb3D({ percent, className = "" }) {
  const slotRef = useRef(null);
  const [drawn, setDrawn] = useState(false);
  const share = percent === null ? 0 : Math.min(100, Math.max(0, percent)) / 100;

  return (
    <>
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <Scene3D scene={MasteryOrbScene} share={share} slotRef={slotRef} fallback={null} onDrawn={() => setDrawn(true)} />
      </div>

      <div
        ref={slotRef}
        role="img"
        aria-label={percent === null ? "Quiz mastery: no quizzes taken yet" : `Quiz mastery: ${Math.round(percent)}%`}
        className={`relative flex aspect-square items-center justify-center ${className}`}
      >
        {!drawn && <GlassOrb share={share} />}
        <div aria-hidden="true" className="orb-label">
          <span className="font-display text-4xl font-extrabold leading-none tabular-nums">
            {percent === null ? "0%" : <AnimatedNumber value={percent} suffix="%" />}
          </span>
          <span className="mt-1 text-xs font-semibold">{percent === null ? "No quizzes yet" : "Quiz mastery"}</span>
        </div>
      </div>
    </>
  );
}

export default MasteryOrb3D;
