import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, m, useMotionValue, useTransform } from "framer-motion";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  Flame,
  RefreshCcw,
  RotateCcw,
  Shuffle,
  SkipForward,
} from "lucide-react";

import { getFlashcardDeck, updateFlashcardStatus } from "../api/api";
import { cachedItem, refreshStudyData } from "../api/queries";
import PageBody from "../components/PageBody";
import FocusHeader from "../components/shell/FocusHeader";
import MarkdownContent from "../components/MarkdownContent";
import Alert from "../components/ui/Alert";
import Confetti from "../components/ui/Confetti";
import TactileButton from "../components/ui/TactileButton";
import { DeckSkeleton, Loading } from "../components/ui/Skeletons";
import ScoreRing from "../components/ui/ScoreRing";
import Figures from "../components/ui/Figures";
import Kbd from "../components/ui/Kbd";
import { formatUpcoming, isTypingTarget, plural, TONE_TEXT } from "../components/ui/helpers";
import { ConnectionError } from "../lib/network";
import { KNOWN_CARDS_TARGET } from "../lib/studyPath";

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

function inOrder(count) {
  return Array.from({ length: count }, (_, index) => index);
}

// Where the cards to review today are in the deck
function dueIndices(cards) {
  return inOrder(cards.length).filter((index) => cards[index].is_due);
}

function shuffled(items) {
  const copy = [...items];

  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  return copy;
}

// One side of the flip card. Solid (not frosted) because
// backdrop-filter doesn't work inside a preserve-3d context.
function CardFace({ side, card }) {
  const isBack = side === "back";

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

        {card.is_known && (
          <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800 dark:text-emerald-400">
            <Check size={15} strokeWidth={3} />
            Known
          </span>
        )}
      </div>

      {/* m-auto centres short text and still lets long text scroll */}
      <div className="mt-4 flex min-h-0 flex-1 overflow-y-auto text-center">
        <MarkdownContent
          content={isBack ? card.answer : card.question}
          className={`m-auto [&_p]:text-balance [&_p]:text-foreground ${
            isBack
              ? "[&_p]:text-xl [&_p]:leading-relaxed sm:[&_p]:text-2xl"
              : "[&_p]:font-display [&_p]:text-2xl [&_p]:font-bold [&_p]:leading-snug sm:[&_p]:text-3xl"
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

function FlashcardStudy() {
  const navigate = useNavigate();
  const { subjectId, deckId } = useParams();

  const [deck, setDeck] = useState(null);

  // Study session: an ordering of card indices and a cursor into it
  const [order, setOrder] = useState([]);
  const [position, setPosition] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [direction, setDirection] = useState(0);
  const [sessionResults, setSessionResults] = useState({});

  const [loading, setLoading] = useState(true);
  const [reloads, reload] = useReducer((count) => count + 1, 0);
  const [error, setError] = useState("");
  // Answers the backend never got, as { card, isKnown }
  const [unsaved, setUnsaved] = useState([]);

  useEffect(() => {
    async function loadDeck() {
      try {
        setError("");

        const data = await getFlashcardDeck(deckId);

        setDeck(data.deck);

        // Start with today's queue, or the whole deck if nothing is due
        const loaded = data.deck?.cards || [];
        const due = dueIndices(loaded);

        setOrder(due.length > 0 ? due : inOrder(loaded.length));
        setPosition(0);
      } catch (err) {
        setError(
          err.message ||
            "Could not load flashcard deck."
        );
      } finally {
        setLoading(false);
      }
    }

    loadDeck();
  }, [deckId, reloads]);

  const cards = useMemo(() => deck?.cards || [], [deck]);
  const total = order.length;
  const complete = total > 0 && position >= total;
  const currentCard = complete ? null : cards[order[position]];
  const remaining = Math.max(0, total - position - 1);
  const knownCount = cards.filter((card) => card.is_known).length;

  const dueCount = cards.filter((card) => card.is_due).length;
  const nextReview = cards
    .map((card) => card.next_review_at)
    .filter(Boolean)
    .sort((a, b) => new Date(a) - new Date(b))[0];

  const marked = Object.values(sessionResults);
  const gotItCount = marked.filter(Boolean).length;
  const learningCount = marked.length - gotItCount;

  // Answering every card, and knowing most of them, is worth a party.
  // Skipping to the end isn't.
  const answeredAll = total > 0 && marked.length === total;
  const mastered = answeredAll && (gotItCount / total) * 100 >= KNOWN_CARDS_TARGET;

  // Consecutive "Got it"s leading up to the current card
  let streak = 0;
  for (let i = position - 1; i >= 0; i -= 1) {
    if (sessionResults[cards[order[i]]?.id] !== true) break;
    streak += 1;
  }

  function startSession(newOrder) {
    setOrder(newOrder);
    setPosition(0);
    setFlipped(false);
    setDirection(0);
    setSessionResults({});
    setError("");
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

    const card = currentCard;

    if (isKnown) {
      navigator.vibrate?.(15);
    }

    setSessionResults((current) => ({ ...current, [card.id]: isKnown }));

    // Move on immediately; the save happens in the background and
    // is rolled back if it fails.
    advance(isKnown ? 1 : -1);
    saveMark(card, isKnown);
  }

  function saveMark(card, isKnown) {
    const updateCard = (changes) =>
      setDeck((current) => ({
        ...current,
        cards: current.cards.map((item) =>
          item.id === card.id ? { ...item, ...changes } : item
        ),
      }));
    // A newer answer for a card replaces the one waiting to be sent
    const others = (waiting) => waiting.filter((item) => item.card.id !== card.id);

    setUnsaved(others);
    updateCard({ is_known: isKnown, is_due: false });

    updateFlashcardStatus(deckId, card.id, isKnown)
      .then((data) => {
        // Now with its next review date
        updateCard(data.card);
        refreshStudyData();
      })
      .catch((err) => {
        updateCard({ is_known: card.is_known, is_due: card.is_due });

        if (err instanceof ConnectionError) {
          setUnsaved((waiting) => [...others(waiting), { card, isKnown }]);
          return;
        }

        setError(
          err.message ||
            "Could not save your answer for a card. Please try it again."
        );
      });
  }

  function retryUnsaved() {
    unsaved.forEach(({ card, isKnown }) => saveMark(card, isKnown));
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

  const learningIndices = order.filter(
    (index) => sessionResults[cards[index]?.id] === false
  );

  // The list it was opened from knows the title before the deck has loaded
  const title = deck?.title || cachedItem("decks", deckId)?.title || "Flashcards";

  return (
    <div className="workspace isolate min-h-dvh overflow-x-clip text-foreground">
      <FocusHeader
        backTo={`/subjects/${subjectId}?tab=flashcards`}
        backLabel="Back to subject"
        title={title}
      />

      <PageBody width="max-w-3xl">
        {loading ? (
          <Loading label="Loading the cards">
            <DeckSkeleton />
          </Loading>
        ) : error && !deck ? (
          <Alert
            onRetry={() => {
              setLoading(true);
              reload();
            }}
          >
            {error}
          </Alert>
        ) : cards.length === 0 ? (
          <div className="py-12 text-lg text-foreground-soft">
            This deck has no cards.
          </div>
        ) : (
          <>

            {/* Session momentum */}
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

                  {dueCount > 0 && (
                    <span className="flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-sm font-bold text-white">
                      <CalendarClock size={15} />
                      {dueCount} due today
                    </span>
                  )}

                  <span className="font-semibold text-emerald-800 dark:text-emerald-400">
                    {knownCount}/{cards.length} known
                  </span>
                </div>
              </div>

              <div
                className="mt-3 flex h-2.5 gap-1"
                role="progressbar"
                aria-label="Session progress"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={Math.min(position, total)}
              >
                {order.map((cardIndex, index) => {
                  const result = sessionResults[cards[cardIndex]?.id];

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

            {!complete && marked.length === 0 && dueCount < cards.length && (
              <p className="mt-4 text-foreground-soft">
                {dueCount === 0 ? (
                  <>Nothing is due today. The next review is {formatUpcoming(nextReview)}, so this is extra practice.</>
                ) : total === dueCount ? (
                  <>
                    Just the {plural(dueCount, "card")} due today.{" "}
                    <button
                      type="button"
                      onClick={() => startSession(inOrder(cards.length))}
                      className="font-semibold text-brand-500 underline-offset-4 hover:underline"
                    >
                      Study all {cards.length} instead
                    </button>
                  </>
                ) : null}
              </p>
            )}

            {error && (
              <Alert className="mt-4">{error}</Alert>
            )}

            {unsaved.length > 0 && (
              <Alert onRetry={retryUnsaved} className="mt-4">
                {navigator.onLine ? "Can't reach StudyPilot right now." : "You're offline."} Your answers are safe while this
                page is open, with {unsaved.length} still to save.
              </Alert>
            )}

            {complete ? (

              /* Deck complete */
              <m.section
                initial={{ opacity: 0, y: 30, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 160, damping: 20 }}
                className="mt-8 py-8 text-center sm:px-10"
              >
                <h2 className="text-3xl font-extrabold sm:text-4xl">
                  {marked.length === 0
                    ? "You flicked through the whole deck"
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
                    { label: "Still learning", value: learningCount, tone: TONE_TEXT.okay },
                    { label: "Known in deck", value: `${knownCount}/${cards.length}` },
                  ]}
                />

                <p className="mt-8 text-foreground-soft">
                  {dueCount > 0
                    ? `${plural(dueCount, "card")} still due today.`
                    : nextReview && `You're done for today. The next review is ${formatUpcoming(nextReview)}.`}
                </p>

                <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
                  {dueCount > 0 && (
                    <TactileButton
                      icon={CalendarClock}
                      onClick={() => startSession(dueIndices(cards))}
                    >
                      Review {dueCount} due
                    </TactileButton>
                  )}

                  {learningIndices.length > 0 && (
                    <TactileButton
                      variant="warning"
                      icon={RefreshCcw}
                      onClick={() => startSession(learningIndices)}
                    >
                      Review {learningIndices.length} still learning
                    </TactileButton>
                  )}

                  <TactileButton
                    icon={Shuffle}
                    onClick={() => startSession(shuffled(inOrder(cards.length)))}
                  >
                    Shuffle & replay
                  </TactileButton>

                  <TactileButton
                    variant="secondary"
                    icon={RotateCcw}
                    onClick={() => startSession(inOrder(cards.length))}
                  >
                    Replay in order
                  </TactileButton>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(`/subjects/${subjectId}`, { viewTransition: true })}
                  className="mt-7 font-semibold text-foreground-soft underline-offset-4 hover:text-foreground hover:underline"
                >
                  Back to subject
                </button>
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
        )}

      </PageBody>

    </div>
  );
}

export default FlashcardStudy;
