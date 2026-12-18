import { useRef } from "react";
import { useNavigate } from "react-router-dom";
import { m, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowRight } from "lucide-react";

import Book from "./book/Book";
import BookCards from "./book/BookCards";
import TactileButton from "./ui/TactileButton";

// A textbook that opens as you scroll and shows what the app does, a spread
// at a time. `progress` runs from 0 to 1 over the section.

// `still` is the moment that sums up the chapter, for reduced motion
const CHAPTERS = [
  {
    title: "Open the book on your own lectures",
    text: "Every PDF you upload becomes something you can study, not just read.",
    range: [0, 0.01, 0.06, 0.1],
    show: [1, 1, 1, 0],
  },
  {
    title: "A PDF goes in, a path comes out",
    text: "Each subject becomes five clear steps, so you always know what to do next.",
    range: [0.15, 0.2, 0.43, 0.47],
    show: [0, 1, 1, 0],
    still: 0.39,
  },
  {
    title: "Ask, and see where the answer came from",
    text: "The tutor answers from your lectures and points to the exact page.",
    range: [0.5, 0.55, 0.69, 0.73],
    show: [0, 1, 1, 0],
    still: 0.67,
  },
  {
    title: "Remember it, then prove it",
    text: "Flashcards come back just before you'd forget them. Timed exams show you're ready.",
    range: [0.77, 0.82, 0.99, 1],
    show: [0, 1, 1, 1],
    still: 1,
  },
];

function Words({ chapter }) {
  return (
    <>
      <h2 className="mx-auto max-w-3xl text-balance text-3xl font-bold leading-[1.08] sm:text-5xl">{chapter.title}</h2>
      <p className="mx-auto mt-3 max-w-xl text-balance leading-relaxed text-foreground-soft sm:text-lg">{chapter.text}</p>
    </>
  );
}

function Chapter({ progress, chapter }) {
  const opacity = useTransform(progress, chapter.range, chapter.show);
  const y = useTransform(opacity, (value) => (1 - value) * 22);

  return (
    <m.div style={{ opacity, y }} className="col-start-1 row-start-1">
      <Words chapter={chapter} />
    </m.div>
  );
}

function StartButton() {
  const navigate = useNavigate();

  return (
    <TactileButton size="lg" icon={ArrowRight} onClick={() => navigate("/register")}>
      Start studying free
    </TactileButton>
  );
}

function ScrollBook() {
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 32, restDelta: 0.0005 });
  const opacity = useTransform(progress, [0.9, 0.96], [0, 1]);
  const y = useTransform(progress, [0.9, 0.96], [24, 0]);
  // Not clickable, or reachable with Tab, until it's there to see
  const visibility = useTransform(opacity, (value) => (value > 0.05 ? "visible" : "hidden"));

  return (
    <section ref={ref} aria-label="What StudyPilot does" className="book-show relative h-[340vh] lg:h-[400vh]">
      <div className="sticky top-0 flex h-dvh flex-col items-center overflow-hidden px-5 pt-24 sm:pt-28">
        <div aria-hidden="true" className="book-glow" />

        <div className="relative grid w-full text-center">
          {CHAPTERS.map((chapter) => (
            <Chapter key={chapter.title} progress={progress} chapter={chapter} />
          ))}
        </div>

        <div aria-hidden="true" className="relative flex flex-1 items-center justify-center pb-40 lg:pb-20">
          <div className="book-stage">
            <Book progress={progress} />
            <BookCards progress={progress} />
          </div>
        </div>

        <m.div style={{ opacity, y, visibility }} className="absolute bottom-6">
          <StartButton />
        </m.div>
      </div>
    </section>
  );
}

// Reduced motion: the three open spreads, one under the other
function StillSpread({ chapter }) {
  const progress = useMotionValue(chapter.still);

  return (
    <div className="flex flex-col items-center text-center">
      <Words chapter={chapter} />
      <div aria-hidden="true" className="relative mt-10 pb-28 text-left lg:pb-10">
        <div className="book-stage">
          <Book progress={progress} />
          <BookCards progress={progress} />
        </div>
      </div>
    </div>
  );
}

function StillBook() {
  return (
    <section aria-label="What StudyPilot does" className="book-show overflow-hidden px-5 py-20">
      <div className="space-y-20">
        {CHAPTERS.filter((chapter) => chapter.still).map((chapter) => (
          <StillSpread key={chapter.title} chapter={chapter} />
        ))}
      </div>
      <div className="mt-12 text-center">
        <StartButton />
      </div>
    </section>
  );
}

function ScrollBookShowcase() {
  return useReducedMotion() ? <StillBook /> : <ScrollBook />;
}

export default ScrollBookShowcase;
