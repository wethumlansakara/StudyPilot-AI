import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";

import { startIntroScene } from "./cinematic/introScene";
import {
  closeIntro,
  markIntroSeen,
  prefersReducedMotion,
  restoreFocus,
  revealPage,
  useIntroOpen,
} from "../lib/intro";
import "./IntroSplash.css";

const MOTION_MS = 5400;
const STILL_MS = 1300;
const DISSOLVE_MS = 900;

function Letters({ text, from, className = "" }) {
  return (
    <span className={`inline-block whitespace-nowrap ${className}`}>
      {[...text].map((letter, index) => (
        <span key={index} className="intro-letter" style={{ animationDelay: `${from + index * 0.045}s` }}>
          {letter}
        </span>
      ))}
    </span>
  );
}

const COIN_LAYERS = Array.from({ length: 12 }, (_, index) => index * 1.5 - 18);

// The compass logo as a solid coin. Its needle swings round and settles.
function Emblem({ ref }) {
  return (
    <div ref={ref} className="intro-emblem">
      <div className="intro-halo" />
      <div className="intro-shock" />
      <div className="intro-coin">
        {COIN_LAYERS.map((depth) => (
          <span key={depth} className="intro-coin-edge" style={{ transform: `translateZ(${depth}px)` }} />
        ))}
        <span className="intro-coin-face" />
        <svg viewBox="0 0 100 100" className="intro-coin-ring">
          <circle cx="50" cy="50" r="30" fill="none" stroke="currentColor" strokeWidth="6" />
        </svg>
        <svg viewBox="0 0 100 100" className="intro-needle">
          <path d="M66 34 55 55 45 45Z" fill="currentColor" />
          <path d="M34 66 45 45 55 55Z" fill="currentColor" opacity="0.55" />
        </svg>
      </div>
    </div>
  );
}

// Dust becomes the emblem, then the words land
function MotionStage({ leaving, still }) {
  const canvasRef = useRef(null);
  const emblemRef = useRef(null);
  const leftAt = useRef(0);

  useEffect(() => {
    if (leaving) {
      leftAt.current = performance.now();
    }
  }, [leaving]);

  useEffect(() => {
    if (still) {
      return undefined;
    }

    const stop = startIntroScene(canvasRef.current, emblemRef.current, () =>
      leftAt.current ? Math.min(1, (performance.now() - leftAt.current) / DISSOLVE_MS) : 0
    );

    return () => stop?.();
  }, [still]);

  return (
    <div className="intro-stage" aria-hidden="true">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      <Emblem ref={emblemRef} />

      <p className="intro-title">
        <Letters text="StudyPilot" from={2.25} /> <Letters text="AI" from={2.75} className="text-marker" />
      </p>
      <p className="intro-tagline">
        <span className="intro-less">Read less.</span> <span className="intro-more">Master more.</span>
      </p>
    </div>
  );
}

function Intro() {
  const skipRef = useRef(null);
  const [still] = useState(prefersReducedMotion);
  const [leaving, setLeaving] = useState(false);

  const leave = useCallback(() => setLeaving(true), []);

  useEffect(() => {
    const page = document.documentElement;

    markIntroSeen();
    skipRef.current.focus({ preventScroll: true });
    page.style.overflow = "hidden";

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        leave();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      page.style.overflow = "";
    };
  }, [leave]);

  useEffect(() => {
    const timer = setTimeout(leave, still ? STILL_MS : MOTION_MS);

    return () => clearTimeout(timer);
  }, [still, leave]);

  useEffect(() => {
    if (!leaving) {
      return undefined;
    }

    revealPage();
    const timer = setTimeout(closeIntro, DISSOLVE_MS);

    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="StudyPilot AI. Read less. Master more."
      data-leaving={leaving || undefined}
      data-still={still || undefined}
      className="intro"
      style={{ "--dissolve": `${DISSOLVE_MS}ms` }}
    >
      <MotionStage leaving={leaving} still={still} />

      <button ref={skipRef} type="button" onClick={leave} className="intro-control right-5 gap-2 px-5 sm:right-8">
        Skip Intro
        <ArrowRight size={18} />
      </button>
    </div>
  );
}

function IntroSplash() {
  const open = useIntroOpen();

  useEffect(() => {
    if (!open) {
      restoreFocus();
    }
  }, [open]);

  return open ? <Intro /> : null;
}

export default IntroSplash;
