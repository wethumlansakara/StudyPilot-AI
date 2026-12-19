import { useEffect, useId, useState } from "react";
import { AnimatePresence } from "framer-motion";

import Dialog from "./ui/Dialog";
import TactileButton from "./ui/TactileButton";
import "./WritingScene.css";

const LINES = ["60%", "100%", "92%", "100%", "74%", "100%", "88%", "45%"];

const CARDS = [
  { "--lean": "-5deg", "--lift": "0.9rem", "--wait": "0.2s" },
  { "--lean": "3deg", "--lift": "0.1rem", "--wait": "1.1s" },
  { "--lean": "-1deg", "--lift": "-0.7rem", "--wait": "2s" },
];

function Scene() {
  return (
    <div aria-hidden="true" className="writing-scene">
      <div className="writing-page" />
      <div className="writing-page" />
      <div className="writing-page">
        {LINES.map((width, index) => (
          <span key={index} className="writing-line" style={{ width }} />
        ))}
        <span className="writing-beam" />
      </div>
      {CARDS.map((style) => (
        <div key={style["--wait"]} className="writing-card" style={style}>
          <b>?</b>
          <span className="writing-option" />
          <span className="writing-option" />
        </div>
      ))}
    </div>
  );
}

// How long it has been going. The backend can't say how far it is.
function Elapsed() {
  const [started] = useState(() => Date.now());
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);

    return () => clearInterval(timer);
  }, [started]);

  return (
    <span aria-hidden="true" className="tabular-nums">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")} so far
    </span>
  );
}

// Shown while the AI writes questions. Hiding it doesn't stop anything.
function WritingScene({ open, title, detail }) {
  const titleId = useId();
  const [hidden, setHidden] = useState(false);

  // The next one starts out visible again
  if (!open && hidden) {
    setHidden(false);
  }

  return (
    <AnimatePresence>
      {open && !hidden && (
        <Dialog labelledBy={titleId} onClose={() => setHidden(true)} className="max-w-md">
          <div className="overflow-y-auto px-6 pb-6 pt-8 text-center sm:px-8 sm:pb-8">
            <Scene />
            <h2 id={titleId} className="mt-6 text-2xl font-bold sm:text-3xl">{title}</h2>
            <p className="mt-2 text-foreground-soft">{detail}</p>
            <p className="mt-4 text-sm text-muted-foreground">
              This can take a minute or two. Wait here and it opens by itself, or carry on and we'll tell you when it's ready. <Elapsed />
            </p>
            <TactileButton variant="secondary" onClick={() => setHidden(true)} className="mt-6">
              Carry on studying
            </TactileButton>
          </div>
        </Dialog>
      )}
    </AnimatePresence>
  );
}

export default WritingScene;
