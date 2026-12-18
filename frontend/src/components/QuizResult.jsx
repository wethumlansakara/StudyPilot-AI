import { useEffect, useState } from "react";
import { m, useReducedMotion } from "framer-motion";
import { ArrowRight, RotateCcw, Trophy, Zap } from "lucide-react";

import Confetti from "./ui/Confetti";
import Figures from "./ui/Figures";
import Meter from "./ui/Meter";
import ScoreRing from "./ui/ScoreRing";
import TactileButton from "./ui/TactileButton";
import { scoreTone, TONE_BAR, TONE_TEXT } from "./ui/helpers";
import { PASS_SCORE } from "../lib/studyPath";

// Seconds for the ring to fill. The rest waits until the score has landed.
const RING_SECONDS = 1.2;

const SPRING = { type: "spring", stiffness: 260, damping: 22 };

function resultHeadline(score) {
  if (score === null) return "Submitted for self-review";
  if (score >= 90) return "Outstanding!";
  if (score >= PASS_SCORE) return "Strong result";
  if (score >= 40) return "Getting there";
  return "Keep practising";
}

// Score per topic from the graded questions, weakest first
function topicsOf(reviewed) {
  const topics = new Map();

  for (const { item, status } of reviewed) {
    if (status === "written" || !item.topic) continue;

    const topic = topics.get(item.topic) || { name: item.topic, correct: 0, total: 0 };

    topic.total += 1;
    topic.correct += status === "correct" ? 1 : 0;
    topics.set(item.topic, topic);
  }

  return [...topics.values()]
    .map((topic) => ({ ...topic, percent: (topic.correct / topic.total) * 100 }))
    .sort((a, b) => a.percent - b.percent || b.total - a.total);
}

function TopicRow({ topic, lit, delay, onPractise, disabled }) {
  const tone = scoreTone(topic.percent);
  const missed = topic.correct < topic.total;

  return (
    <m.li
      initial={false}
      animate={{ opacity: lit ? 1 : 0.3 }}
      transition={{ duration: 0.35, delay }}
      className="flex items-center gap-4 rounded-2xl border border-border py-2 pl-4 pr-2"
    >
      <div className="min-w-0 flex-1 py-1.5">
        <p className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 break-words font-semibold">{topic.name}</span>
          <span className={`shrink-0 text-sm font-bold ${TONE_TEXT[tone]}`}>
            {topic.percent >= PASS_SCORE ? "Strong" : "Needs work"}, {topic.correct}/{topic.total}
          </span>
        </p>
        {/* Keyed, so it fills as the topic lights up */}
        <Meter key={String(lit)} value={lit ? topic.percent : 0} tone={TONE_BAR[tone]} className="mt-2" />
      </div>

      {missed && (
        <button
          type="button"
          onClick={() => onPractise(topic.name)}
          disabled={disabled}
          aria-label={`Practise ${topic.name}`}
          title={`Practise ${topic.name}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-brand-500 transition-colors hover:bg-brand-500/12 disabled:opacity-40"
        >
          <Zap size={18} />
        </button>
      )}
    </m.li>
  );
}

// The score, revealed in order: the ring fills, the score lands, then the
// topics light up. `previousBest` is the best earlier score, or null when
// this is the first. The buttons work from the start.
function QuizResult({ result, reviewed, note, isExam, previousBest, practising, onPractise, onRetake, onBack }) {
  const still = useReducedMotion();
  const score = result.score_percent === null ? null : Number(result.score_percent);
  const [landed, setLanded] = useState(still || score === null);

  useEffect(() => {
    if (landed) {
      return undefined;
    }

    const timer = setTimeout(() => setLanded(true), RING_SECONDS * 1000);

    return () => clearTimeout(timer);
  }, [landed]);

  const personalBest = score !== null && previousBest !== null && score > previousBest;
  const topics = topicsOf(reviewed);
  const weakest = topics.find((topic) => topic.correct < topic.total);

  return (
    <m.section
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 150, damping: 18 }}
      className="py-8 text-center sm:px-10"
    >
      <m.h2
        initial={false}
        animate={{ opacity: landed ? 1 : 0, y: landed ? 0 : 12 }}
        transition={SPRING}
        className="text-3xl font-extrabold sm:text-4xl"
      >
        {resultHeadline(score)}
      </m.h2>

      {note && <p className="mt-2 text-foreground-soft">{note}</p>}

      <div className="relative mt-7 flex justify-center">
        {landed && score !== null && (score >= PASS_SCORE || personalBest) && <Confetti />}
        <m.div
          initial={false}
          animate={{ scale: landed && !still && score !== null ? [1, 1.09, 1] : 1 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        >
          <ScoreRing
            value={score}
            size={200}
            duration={RING_SECONDS}
            label="Quiz score"
            sublabel={
              result.graded_questions > 0
                ? `${result.correct_count}/${result.graded_questions} correct`
                : "no auto-graded questions"
            }
          />
        </m.div>
      </div>

      {personalBest && (
        <m.p
          role="status"
          initial={false}
          animate={{ opacity: landed ? 1 : 0, scale: landed ? 1 : 0.7 }}
          transition={{ ...SPRING, damping: 14 }}
          className="mx-auto mt-6 flex w-fit items-center gap-2 rounded-full bg-marker px-4 py-2 font-bold text-ink"
        >
          <Trophy size={18} />
          Personal best, up from {Math.round(previousBest)}%
        </m.p>
      )}

      <Figures
        className="mt-8 justify-center"
        items={[
          { label: "Correct", value: result.correct_count, tone: TONE_TEXT.great },
          { label: "Incorrect", value: result.graded_questions - result.correct_count, tone: TONE_TEXT.low },
          { label: "To self-check", value: result.total_questions - result.graded_questions },
        ]}
      />

      {topics.length > 0 && (
        <div className="mt-9 text-left">
          <h3 className="text-lg font-bold">By topic</h3>
          <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {topics.map((topic, index) => (
              <TopicRow
                key={topic.name}
                topic={topic}
                lit={landed}
                delay={still ? 0 : 0.25 + index * 0.12}
                onPractise={onPractise}
                disabled={practising}
              />
            ))}
          </ul>
        </div>
      )}

      {weakest && (
        <div className="mt-8">
          <TactileButton size="lg" icon={Zap} loading={practising} onClick={() => onPractise(weakest.name)}>
            Practise what you missed
          </TactileButton>
          <p className="mt-3 text-sm text-foreground-soft">Five new questions on {weakest.name}, your weakest topic here.</p>
        </div>
      )}

      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <TactileButton variant="secondary" icon={RotateCcw} onClick={onRetake}>
          {isExam ? "Retake exam" : "Retake quiz"}
        </TactileButton>
        <TactileButton variant={weakest ? "secondary" : "primary"} icon={ArrowRight} onClick={onBack}>
          Back to subject
        </TactileButton>
      </div>
    </m.section>
  );
}

export default QuizResult;
