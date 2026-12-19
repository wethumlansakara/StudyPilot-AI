import { useRef } from "react";
import { m, useMotionValue, useTransform } from "framer-motion";
import { Check, RefreshCcw } from "lucide-react";

import MarkdownContent from "../MarkdownContent";

// How a card leaves the stage: right for "Got it" (+1), left for
// "Still learning" (-1), up for a skip (0).
const CARD_VARIANTS = {
  enter: { opacity: 0, y: 46, scale: 0.92 },
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    transition: { type: "spring", stiffness: 260, damping: 26 },
  },
  exit: (direction) => ({
    opacity: 0,
    x: direction * 560,
    y: direction === 0 ? -60 : 30,
    transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] },
  }),
};

// How far, or how fast, a card has to be thrown to count as an answer
const SWIPE_DISTANCE = 110;
const SWIPE_SPEED = 650;

const LONG_TEXT = 220;

// One side of the flip card. Solid (not frosted) because
// backdrop-filter doesn't work inside a preserve-3d context.
function CardFace({ side, card }) {
  const isBack = side === "back";
  const text = isBack ? card.answer : card.question;
  // More than a few lines read better small and from the left
  const long = text.length > LONG_TEXT;

  return (
    <div
      className={`absolute inset-0 flex flex-col overflow-hidden rounded-[1.75rem] border-2 bg-surface p-6 shadow-[var(--overlay-shadow)] [backface-visibility:hidden] sm:p-9 ${
        isBack ? "border-emerald-500/60 [transform:rotateY(180deg)]" : "border-border"
      }`}
    >
      <div className="flex items-center justify-between">
        <span
          className={`font-display text-lg font-bold ${
            isBack
              ? "text-emerald-800 dark:text-emerald-400"
              : "text-brand-500"
          }`}
        >
          {isBack ? "Answer" : "Question"}
        </span>

        {card.source ? (
          <span className="min-w-0 truncate pl-4 text-sm font-semibold text-muted-foreground">{card.source}</span>
        ) : card.is_known && (
          <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800 dark:text-emerald-400">
            <Check size={15} strokeWidth={3} />
            Known
          </span>
        )}
      </div>

      {/* m-auto centres short text and still lets long text scroll */}
      <div className="mt-4 flex min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <MarkdownContent
          content={text}
          className={`m-auto [&_p]:text-foreground ${
            long
              ? "w-full text-left"
              : isBack
              ? "text-center [&_p]:text-balance [&_p]:text-xl [&_p]:leading-relaxed sm:[&_p]:text-2xl"
              : "text-center [&_p]:text-balance [&_p]:font-display [&_p]:text-2xl [&_p]:font-bold [&_p]:leading-snug sm:[&_p]:text-3xl"
          }`}
        />
      </div>

      <p className="mt-4 text-center text-sm text-muted-foreground">
        {isBack ? "Tap to see the question" : "Tap or press Space to reveal"}
      </p>
    </div>
  );
}

// The card on top: click to flip, or throw it right for "Got it" and left
// for "Still learning"
function StudyCard({ card, flipped, direction, onFlip, onSwipe }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-400, 400], [-16, 16]);
  const gotIt = useTransform(x, [24, SWIPE_DISTANCE], [0, 1]);
  const learning = useTransform(x, [-SWIPE_DISTANCE, -24], [1, 0]);
  const dragged = useRef(false);

  return (
    <m.div
      custom={direction}
      variants={CARD_VARIANTS}
      initial="enter"
      animate="center"
      exit="exit"
      style={{ x, rotate }}
      drag="x"
      dragSnapToOrigin
      onPointerDownCapture={() => {
        dragged.current = false;
      }}
      onDragStart={() => {
        dragged.current = true;
      }}
      onDragEnd={(_, { offset, velocity }) => {
        if (Math.abs(offset.x) > SWIPE_DISTANCE || Math.abs(velocity.x) > SWIPE_SPEED) {
          onSwipe(offset.x > 0);
        }
      }}
      className="absolute inset-0 cursor-grab active:cursor-grabbing"
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={flipped ? "Show the question" : "Reveal the answer"}
        // Letting go of a dragged card isn't a click on it
        onClick={() => !dragged.current && onFlip()}
        onKeyDown={(event) => {
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            onFlip();
          }
        }}
        className="h-full w-full rounded-[1.75rem] perspective-[1400px]"
      >
        <m.div
          className="relative h-full w-full preserve-3d"
          initial={false}
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={{ type: "spring", stiffness: 220, damping: 22, mass: 0.9 }}
        >
          <CardFace side="front" card={card} />
          <CardFace side="back" card={card} />
        </m.div>
      </div>

      <m.span
        aria-hidden="true"
        style={{ opacity: gotIt }}
        className="pointer-events-none absolute -top-4 left-6 flex -rotate-6 items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 font-display text-lg font-bold text-white"
      >
        <Check size={20} strokeWidth={3} />
        Got it
      </m.span>
      <m.span
        aria-hidden="true"
        style={{ opacity: learning }}
        className="pointer-events-none absolute -top-4 right-6 flex rotate-6 items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 font-display text-lg font-bold text-ink"
      >
        <RefreshCcw size={18} />
        Still learning
      </m.span>
    </m.div>
  );
}

export default StudyCard;
