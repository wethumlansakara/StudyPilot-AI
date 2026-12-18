import { useEffect, useRef, useState } from "react";
import { m, useInView, useReducedMotion } from "framer-motion";
import { FileText } from "lucide-react";

import Highlight from "./ui/Highlight";

const OPENING = "With a three-way handshake. ";
const CITED = "The client sends SYN, the server replies with SYN-ACK, and the client confirms with ACK.";
const LENGTH = OPENING.length + CITED.length;

const LETTERS_PER_SECOND = 55;

const DROP = { type: "spring", stiffness: 420, damping: 20 };

// How many letters are written so far, once `running`
function useTyping(running) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!running) {
      return undefined;
    }

    const started = performance.now();
    let frame = requestAnimationFrame(function write(now) {
      const next = Math.min(LENGTH, Math.round(((now - started) / 1000) * LETTERS_PER_SECOND));

      setCount(next);

      if (next < LENGTH) {
        frame = requestAnimationFrame(write);
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [running]);

  return count;
}

// The rest of the sentence is there but unseen, so nothing moves as it's written
function Written({ text, count }) {
  return (
    <>
      {text.slice(0, count)}
      <span className="invisible">{text.slice(count)}</span>
    </>
  );
}

// A question answered as the tutor does it: the answer is written, the page it
// came from drops in, and the sentence taken from it is highlighted.
function TutorDemo() {
  const ref = useRef(null);
  const still = useReducedMotion();
  const seen = useInView(ref, { once: true, amount: 0.6 });
  const typed = useTyping(seen && !still);
  const count = still ? LENGTH : typed;
  const done = count === LENGTH;

  return (
    <div ref={ref} className="space-y-5 lg:order-last">
      <m.p
        initial={still ? false : { opacity: 0, y: 16 }}
        animate={seen || still ? { opacity: 1, y: 0 } : undefined}
        transition={{ duration: 0.35 }}
        className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-5 py-3 text-lg text-white"
      >
        How does a TCP connection start?
      </m.p>

      <div className="text-lg leading-relaxed sm:text-xl sm:leading-relaxed">
        <p className="sr-only">{OPENING + CITED}</p>
        <p aria-hidden="true">
          <Written text={OPENING} count={count} />
          {/* See-through at night, so the light text stays readable on it */}
          <Highlight active={done} delay={0.45} className="text-foreground dark:[--highlight:rgb(255_221_74/0.3)]">
            <Written text={CITED} count={Math.max(0, count - OPENING.length)} />
          </Highlight>
        </p>
      </div>

      <m.p
        initial={still ? false : { opacity: 0, y: -26, scale: 0.85 }}
        animate={done ? { opacity: 1, y: 0, scale: 1 } : undefined}
        transition={DROP}
        className="inline-flex items-center gap-2 rounded-lg bg-marker px-3 py-1.5 font-semibold text-ink"
      >
        <FileText size={17} />
        Lecture_05.pdf, page 12
      </m.p>
    </div>
  );
}

export default TutorDemo;
