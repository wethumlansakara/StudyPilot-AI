import { m, useTransform } from "framer-motion";
import { ArrowDown, Check, FileText, Sparkles, Timer } from "lucide-react";

import { buildStudyPath } from "../../lib/studyPath";

// What lifts off each spread of the book. Like the book, these follow
// `progress` and are a picture of what the words beside them say.

const PLACE = "absolute left-1/2 top-[19em] w-[min(20rem,86vw)] -translate-x-1/2 lg:top-1/2 lg:-translate-y-1/2";
const ON_RIGHT = "lg:left-[calc(50%+9em)] lg:translate-x-0";
const ON_LEFT = "lg:left-auto lg:right-[calc(50%+9em)] lg:translate-x-0";

// Rises off the page at `from`, and sinks back at `until` if it has one
function Lift({ progress, from, until, side, children }) {
  const times = until ? [from, from + 0.07, until - 0.05, until] : [from, from + 0.07];
  const opacity = useTransform(progress, times, until ? [0, 1, 1, 0] : [0, 1]);
  const y = useTransform(progress, times, until ? [70, 0, 0, -36] : [70, 0]);
  const rotateX = useTransform(progress, times, until ? [34, 0, 0, -12] : [34, 0]);
  const scale = useTransform(progress, times, until ? [0.84, 1, 1, 0.96] : [0.84, 1]);

  return (
    <m.div style={{ opacity, y, rotateX, scale, transformPerspective: 900 }} className={`${PLACE} ${side}`}>
      {children}
    </m.div>
  );
}

function Pop({ progress, at, children, className }) {
  const scale = useTransform(progress, [at, at + 0.018, at + 0.028], [0, 1.18, 1]);

  return (
    <m.span style={{ scale }} className={className}>
      {children}
    </m.span>
  );
}

/* ---------- Page 1: the path ---------- */

const STAGES = buildStudyPath({}).stages;
const DONE = 3;

function PathNode({ progress, stage, index }) {
  const at = 0.25 + index * 0.02;
  const Icon = stage.icon;
  const join = useTransform(progress, [at - 0.015, at + 0.005], [0, 1]);
  const done = index < DONE;
  const tone = done ? "bg-primary text-white" : index === DONE ? "bg-marker text-ink" : "bg-step text-foreground-soft";

  return (
    <li className="relative flex flex-1 flex-col items-center gap-1.5">
      {index > 0 && (
        <m.span
          style={{ scaleX: join }}
          className={`absolute right-1/2 top-[1.05rem] -z-10 h-1 w-full origin-left ${index <= DONE ? "bg-primary" : "bg-step"}`}
        />
      )}
      <Pop progress={progress} at={at} className={`relative flex h-9 w-9 items-center justify-center rounded-full ${tone}`}>
        <Icon size={17} />
        {done && (
          <Pop
            progress={progress}
            at={at + 0.035}
            className="absolute -bottom-1 -right-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-emerald-700 text-white"
          >
            <Check size={11} strokeWidth={3.5} />
          </Pop>
        )}
      </Pop>
      <span className="text-[11px] font-semibold text-foreground-soft">{stage.label}</span>
    </li>
  );
}

function PathCard({ progress }) {
  return (
    <Lift progress={progress} from={0.2} until={0.46} side={ON_RIGHT}>
      <div className="book-card p-5">
        <p className="flex items-center gap-2.5 text-sm font-semibold">
          <FileText size={17} className="text-brand-500" />
          Lecture_05.pdf
        </p>
        <ArrowDown size={16} className="my-2 text-muted-foreground" />
        <p className="font-display text-xl font-bold">Your learning path</p>
        <ol className="isolate -mx-2 mt-4 flex">
          {STAGES.map((stage, index) => (
            <PathNode key={stage.key} progress={progress} stage={stage} index={index} />
          ))}
        </ol>
      </div>
    </Lift>
  );
}

/* ---------- Page 2: the tutor ---------- */

const ANSWER = "Oxygen collects the electrons at the end of the chain. Without it the chain stops, and so does most of the ATP.".split(" ");

function Word({ progress, index, children }) {
  const at = 0.585 + (index / ANSWER.length) * 0.05;
  const opacity = useTransform(progress, [at, at + 0.004], [0, 1]);

  return <m.span style={{ opacity }}>{children} </m.span>;
}

function TutorCard({ progress }) {
  const glow = useTransform(progress, [0.64, 0.66], [0, 1]);

  return (
    <Lift progress={progress} from={0.53} until={0.72} side={ON_LEFT}>
      <div className="book-card p-5">
        <p className="ml-auto w-fit rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[15px] font-medium text-white">
          Why do cells need oxygen?
        </p>
        <div className="mt-4 flex gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-marker text-ink">
            <Sparkles size={16} />
          </span>
          <div>
            <p className="text-[15px] leading-relaxed">
              {ANSWER.map((word, index) => (
                <Word key={index} progress={progress} index={index}>{word}</Word>
              ))}
            </p>
            <span className="relative mt-3 inline-flex">
              <m.span style={{ opacity: glow }} className="book-cite-glow" />
              <Pop
                progress={progress}
                at={0.635}
                className="relative flex items-center gap-1.5 rounded-full bg-marker px-3 py-1 text-sm font-bold text-ink"
              >
                <FileText size={14} />
                Page 11
              </Pop>
            </span>
          </div>
        </div>
      </div>
    </Lift>
  );
}

/* ---------- Page 3: flashcards and the exam ---------- */

const PILE = [
  { x: -20, y: 6, rotate: -9, tone: "bg-brand-300" },
  { x: 18, y: 2, rotate: 6, tone: "bg-primary" },
];

function Under({ progress, card, index }) {
  const span = [0.84 + index * 0.015, 0.92];
  const x = useTransform(progress, span, [0, card.x]);
  const y = useTransform(progress, span, [0, card.y]);
  const rotate = useTransform(progress, span, [0, card.rotate]);

  return <m.div style={{ x, y, rotate }} className={`absolute inset-0 rounded-3xl ${card.tone}`} />;
}

// Half a minute of the exam goes by as you scroll
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function ExamBadge({ progress }) {
  const times = [0.88, 0.94];
  const opacity = useTransform(progress, times, [0, 1]);
  const y = useTransform(progress, times, [-46, 0]);
  const rotate = useTransform(progress, times, [14, 4]);
  const left = useTransform(progress, [0.88, 1], [1800, 1768]);
  const time = useTransform(left, clock);

  return (
    <m.div style={{ opacity, y, rotate }} className="book-card absolute -right-2 -top-9 flex items-center gap-2.5 rounded-2xl! px-3.5 py-2 sm:-right-8">
      <Timer size={20} className="text-brand-500" />
      <span className="leading-tight">
        <span className="block text-[11px] font-semibold text-foreground-soft">Timed exam</span>
        <m.span className="block font-display text-lg font-bold tabular-nums">{time}</m.span>
      </span>
    </m.div>
  );
}

function CardsAndExam({ progress }) {
  return (
    <Lift progress={progress} from={0.8} side={ON_RIGHT}>
      <div className="relative mx-auto h-40 w-64">
        {PILE.map((card, index) => (
          <Under key={card.tone} progress={progress} card={card} index={index} />
        ))}
        <div className="book-card relative flex h-full flex-col items-center justify-center rounded-3xl px-5 pt-3 text-center">
          <p className="text-balance font-display text-lg font-bold leading-snug">What collects the electrons at the end of the chain?</p>
          <p className="mt-3 flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1 text-sm font-semibold text-white">
            <Check size={14} strokeWidth={3} />
            Known, back in 6 days
          </p>
        </div>
        <ExamBadge progress={progress} />
      </div>
    </Lift>
  );
}

function BookCards({ progress }) {
  return (
    <>
      <PathCard progress={progress} />
      <TutorCard progress={progress} />
      <CardsAndExam progress={progress} />
    </>
  );
}

export default BookCards;
