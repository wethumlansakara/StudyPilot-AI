import { lazy, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";

import { seenNumbers } from "../../lib/seenNumbers";
import Scene3D from "../three/Scene3D";
import AnimatedNumber from "../ui/AnimatedNumber";
import { ARC_COLORS, HALOS, MAIN_RADIUS, NODE_COLORS } from "./orbits";
import "./dashboard.css";

const MasteryOrbScene = lazy(() => import("./MasteryOrbScene"));

// The drawing is 100 wide, so a radius of 1 in the scene is 45 here
const UNIT = 45;
const ARC = { cx: 50, cy: 50, r: MAIN_RADIUS * UNIT, fill: "none" };

const NUMBER_ID = "quiz-mastery";

const SQUASH = HALOS.map((halo) => Math.cos((halo.tilt * Math.PI) / 180));

// The same orbits, lying still, in CSS and SVG: without WebGL, with reduced
// motion, and until the scene has been drawn. Then it fades as the scene
// fades in over it.
function FlatOrbits({ share }) {
  const still = useReducedMotion();
  const [from] = useState(() => (seenNumbers.get(NUMBER_ID) ?? 0) / 100);
  // The colours run from the arc's start to its tip. A circle starts at three
  // o'clock; the group around it turns that up to twelve.
  const turn = Math.min(share, 0.6) * Math.PI * 2;

  return (
    <m.div className="orbits-flat" exit={{ opacity: 0 }} transition={{ duration: 0.7 }}>
      <svg viewBox="0 0 100 100" className="block h-full w-full">
        <defs>
          <linearGradient
            id="mastery-arc"
            gradientUnits="userSpaceOnUse"
            x1={50 + ARC.r}
            y1="50"
            x2={50 + ARC.r * Math.cos(turn)}
            y2={50 + ARC.r * Math.sin(turn)}
          >
            {ARC_COLORS.map(([at, color]) => (
              <stop key={at} offset={at} stopColor={color} />
            ))}
          </linearGradient>
        </defs>

        {HALOS.map((halo, index) => (
          <g key={halo.radius} transform={`rotate(${-halo.lean} 50 50)`}>
            <ellipse
              className="orbits-glass"
              cx="50"
              cy="50"
              rx={halo.radius * UNIT}
              ry={halo.radius * UNIT * SQUASH[index]}
              strokeWidth={halo.width * 1.4 * UNIT}
            />
            {halo.nodes.map((place, node) => (
              <circle
                key={place}
                cx={50 + Math.cos(place * Math.PI * 2) * halo.radius * UNIT}
                cy={50 - Math.sin(place * Math.PI * 2) * halo.radius * UNIT * SQUASH[index]}
                r={halo.sizes[node] * UNIT}
                fill={NODE_COLORS[halo.colors[node]]}
              />
            ))}
          </g>
        ))}

        <circle {...ARC} className="orbits-glass" strokeWidth="3.2" />
        {share > 0 && (
          <g transform="rotate(-90 50 50)">
            <m.circle
              {...ARC}
              stroke="url(#mastery-arc)"
              strokeWidth="2.4"
              strokeLinecap="round"
              initial={still ? false : { pathLength: from }}
              animate={{ pathLength: share }}
              transition={{ duration: still ? 0 : 0.7, ease: [0.22, 1, 0.36, 1] }}
            />
          </g>
        )}
      </svg>
    </m.div>
  );
}

// Quiz mastery, 0-100 or null before the first quiz: thin glass halos
// turning round a soft light, one of them carrying the progress arc. The
// number is ordinary text on top, so it's always crisp and upright. `className` sets its width.
function MasteryOrb3D({ percent, className = "" }) {
  const [drawn, setDrawn] = useState(false);
  const share = percent === null ? 0 : Math.min(100, Math.max(0, percent)) / 100;

  return (
    <div
      role="img"
      aria-label={percent === null ? "Quiz mastery: no quizzes taken yet" : `Quiz mastery: ${Math.round(percent)}%`}
      className={`orbits relative flex aspect-square items-center justify-center ${className}`}
    >
      <AnimatePresence>{!drawn && <FlatOrbits share={share} />}</AnimatePresence>

      <div aria-hidden="true" className="absolute inset-0">
        <Scene3D scene={MasteryOrbScene} share={share} fallback={null} onDrawn={() => setDrawn(true)} />
      </div>

      <div aria-hidden="true" className="orbits-label">
        <span className="orbits-number font-display font-extrabold leading-none tabular-nums">
          {percent === null ? "0%" : <AnimatedNumber id={NUMBER_ID} value={percent} suffix="%" />}
        </span>
        <span className="orbits-caption font-semibold">{percent === null ? "No quizzes yet" : "Quiz mastery"}</span>
      </div>
    </div>
  );
}

export default MasteryOrb3D;
