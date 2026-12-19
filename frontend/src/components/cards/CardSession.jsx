import { useEffect, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { ArrowLeft, Check, Flame, RefreshCcw, SkipForward } from "lucide-react";

import { buzz } from "../../lib/haptics";
import { KNOWN_CARDS_TARGET } from "../../lib/studyPath";
import Confetti from "../ui/Confetti";
import Figures from "../ui/Figures";
import Kbd from "../ui/Kbd";
import ScoreRing from "../ui/ScoreRing";
import TactileButton from "../ui/TactileButton";
import { isTypingTarget, TONE_TEXT } from "../ui/helpers";
import StudyCard from "./StudyCard";

// One sitting with a stack of flip cards: a deck, today's review or saved
// questions. `cards` are { id, question, answer }, and `firstOrder` returns
// which of them to show, by their place in the list. onMark(card, isKnown)
// gets every answer.
//
// `status` sits beside the progress bar and `notices` under it. `intro` gets
// { total, start } and shows until the first answer. `children` is the end of
// the session: it gets { learning, start }, where `learning` is the order of
// the cards still being learned and start(order) begins again.
function CardSession({ cards, firstOrder, onMark, status, notices, intro, figure, children }) {
  const [order, setOrder] = useState(firstOrder);
  const [position, setPosition] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [direction, setDirection] = useState(0);
  const [results, setResults] = useState({});

  const total = order.length;
  const complete = position >= total;
  const currentCard = complete ? null : cards[order[position]];
  const remaining = Math.max(0, total - position - 1);

  const marked = Object.values(results);
  const gotItCount = marked.filter(Boolean).length;
  const learning = order.filter((index) => results[cards[index]?.id] === false);

  // Answering every card, and knowing most of them, is worth a party.
  // Skipping to the end isn't.
  const answeredAll = total > 0 && marked.length === total;
  const mastered = answeredAll && (gotItCount / total) * 100 >= KNOWN_CARDS_TARGET;

  // Consecutive "Got it"s leading up to the current card
  let streak = 0;
  for (let i = position - 1; i >= 0; i -= 1) {
    if (results[cards[order[i]]?.id] !== true) break;
    streak += 1;
  }

  function start(newOrder) {
    setOrder(newOrder);
    setPosition(0);
    setFlipped(false);
    setDirection(0);
    setResults({});
  }

  function advance(newDirection) {
    setDirection(newDirection);
    setFlipped(false);
    setPosition((current) => current + 1);
  }

  function handleMark(isKnown) {
    if (!currentCard) {
      return;
    }

    if (isKnown) {
      buzz("good");
    }

    setResults((current) => ({ ...current, [currentCard.id]: isKnown }));
    advance(isKnown ? 1 : -1);
    onMark(currentCard, isKnown);
  }

  function handleBack() {
    if (position === 0) {
      return;
    }

    setDirection(0);
    setFlipped(false);
    setPosition((current) => current - 1);
  }

  // Space flips, 1 / ← = still learning, 2 / → = got it
  useEffect(() => {
    if (!currentCard) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const onControl = Boolean(
        event.target?.closest?.("button, [role='button'], a")
      );

      if (event.key === " " || event.key === "Enter") {
        // Focused buttons (and the card itself) handle these natively
        if (onControl) return;
        event.preventDefault();
        setFlipped((current) => !current);
      } else if (event.key === "1" || event.key === "ArrowLeft") {
        event.preventDefault();
        handleMark(false);
      } else if (event.key === "2" || event.key === "ArrowRight") {
        event.preventDefault();
        handleMark(true);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  return (
    <>
      <div>
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
          <span className="font-display text-lg font-bold">
            {complete ? "Session complete" : `Card ${position + 1} of ${total}`}
          </span>

          <div className="flex items-center gap-2">
            <AnimatePresence>
              {streak >= 2 && (
                <m.span
                  key="streak"
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6 }}
                  className="flex items-center gap-1.5 rounded-full bg-marker px-3 py-1 text-sm font-bold text-ink"
                >
                  <Flame size={15} />
                  {streak} in a row
                </m.span>
              )}
            </AnimatePresence>

            {status}
          </div>
        </div>

        <div
          className={`mt-3 flex h-2.5 ${total > 120 ? "" : total > 30 ? "gap-px" : "gap-1"}`}
          role="progressbar"
          aria-label="Session progress"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={Math.min(position, total)}
        >
          {order.map((cardIndex, index) => {
            const result = results[cards[cardIndex]?.id];

            return (
              <m.span
                key={`${cardIndex}-${index}`}
                className={`flex-1 rounded-full ${
                  result === true
                    ? "bg-emerald-500"
                    : result === false
                    ? "bg-amber-400"
                    : index === position
                    ? "bg-primary"
                    : "bg-foreground/10"
                }`}
                animate={{ scaleY: index === position ? 1.35 : 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 22 }}
              />
            );
          })}
        </div>
      </div>

      {!complete && marked.length === 0 && intro?.({ total, start })}

      {notices}

      {complete ? (
        <m.section
          initial={{ opacity: 0, y: 30, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 160, damping: 20 }}
          className="mt-8 py-8 text-center sm:px-10"
        >
          <h2 className="text-3xl font-extrabold sm:text-4xl">
            {marked.length === 0
              ? "You flicked through them all"
              : answeredAll && gotItCount === total
              ? "Flawless run!"
              : "Nice work, keep going"}
          </h2>

          <div className="relative mt-8 flex justify-center">
            {mastered && <Confetti />}
            <ScoreRing
              value={marked.length ? (gotItCount / marked.length) * 100 : null}
              size={190}
              label="Cards you got"
              sublabel="got it this session"
            />
          </div>

          <Figures
            className="mt-10 justify-center"
            items={[
              { label: "Got it", value: gotItCount, tone: TONE_TEXT.great },
              { label: "Still learning", value: marked.length - gotItCount, tone: TONE_TEXT.okay },
              ...(figure ? [figure] : []),
            ]}
          />

          {children({ learning, start })}
        </m.section>
      ) : (
        <>
          {/* 3D card stage */}
          <div className="relative mx-auto mt-9 h-[min(26rem,52dvh)] min-h-72 w-full max-w-2xl">
            {/* A glow behind the stack for each "Got it" */}
            {gotItCount > 0 && (
              <m.div
                key={gotItCount}
                aria-hidden="true"
                className="pointer-events-none absolute -inset-3 rounded-[2.25rem] bg-emerald-400/60 blur-2xl"
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 1, 0] }}
                transition={{ duration: 0.8, times: [0, 0.25, 1], ease: "easeOut" }}
              />
            )}

            {/* Remaining cards peeking out underneath */}
            {[2, 1].filter((layer) => layer <= remaining).map((layer) => (
              <div
                key={layer}
                aria-hidden="true"
                className="absolute inset-0 rounded-[1.75rem] border-2 border-border bg-surface"
                style={{ transform: `translateY(${layer * 14}px) scale(${1 - layer * 0.045})` }}
              />
            ))}

            <AnimatePresence custom={direction} initial={false}>
              <StudyCard
                key={`${currentCard.id}-${position}`}
                card={currentCard}
                flipped={flipped}
                direction={direction}
                onFlip={() => setFlipped((current) => !current)}
                onSwipe={handleMark}
              />
            </AnimatePresence>
          </div>

          {/* Controls */}
          <div className="mx-auto mt-14 grid max-w-2xl grid-cols-2 gap-3 max-sm:[&_button]:px-3 max-sm:[&_button]:text-base">
            <TactileButton
              variant="warning"
              size="lg"
              icon={RefreshCcw}
              onClick={() => handleMark(false)}
              fullWidth
            >
              Still learning
            </TactileButton>

            <TactileButton
              variant="success"
              size="lg"
              icon={Check}
              onClick={() => handleMark(true)}
              fullWidth
            >
              Got it
            </TactileButton>
          </div>

          <div className="mx-auto mt-5 flex max-w-2xl items-center justify-between">
            <button
              type="button"
              onClick={handleBack}
              disabled={position === 0}
              className="flex items-center gap-1 min-h-11 rounded-full px-3 font-medium text-foreground-soft transition hover:bg-hover hover:text-foreground disabled:opacity-40"
            >
              <ArrowLeft size={15} />
              Back
            </button>

            <div className="hidden items-center gap-3 text-xs text-muted-foreground sm:flex">
              <span className="flex items-center gap-1"><Kbd>Space</Kbd> flip</span>
              <span className="flex items-center gap-1"><Kbd>1</Kbd><Kbd>←</Kbd> learning</span>
              <span className="flex items-center gap-1"><Kbd>2</Kbd><Kbd>→</Kbd> got it</span>
            </div>

            <button
              type="button"
              onClick={() => advance(0)}
              className="flex items-center gap-1 min-h-11 rounded-full px-3 font-medium text-foreground-soft transition hover:bg-hover hover:text-foreground"
            >
              Skip
              <SkipForward size={15} />
            </button>
          </div>
        </>
      )}
    </>
  );
}

export default CardSession;
