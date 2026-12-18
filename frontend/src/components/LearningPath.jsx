import { useEffect, useId, useState } from "react";
import { m, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";

const WIDTH = 1000;
const HEIGHT = 216;
const NODE_Y = [52, 100, 52, 100, 52];

const nodeX = (index) => WIDTH * (0.1 + index * 0.2);

function segment(index) {
  const [x1, x2] = [nodeX(index), nodeX(index + 1)];
  const middle = (x1 + x2) / 2;

  return `M${x1} ${NODE_Y[index]} C${middle} ${NODE_Y[index]} ${middle} ${NODE_Y[index + 1]} ${x2} ${NODE_Y[index + 1]}`;
}

const NODE_STYLE = {
  done: "bg-subject text-white shadow-[0_5px_0_color-mix(in_srgb,var(--accent-solid,var(--color-primary))_68%,#000)]",
  current: "bg-marker text-ink shadow-[0_5px_0_var(--color-marker-edge)]",
  ahead: "bg-step text-foreground-soft shadow-[0_5px_0_var(--color-step-edge)]",
};

// Path id -> the steps that were done when it was last shown
const lastSeen = new Map();

const DRAW = { duration: 0.7, delay: 0.45, ease: [0.45, 0, 0.2, 1] };
const NOW = { duration: 0 };

// One ring of light as a step is finished. It keeps playing through later
// renders, which no longer call the step new.
function Burst({ play }) {
  const [playing] = useState(play);

  return playing ? (
    <m.span
      aria-hidden="true"
      className="absolute inset-0 rounded-full bg-subject"
      initial={{ scale: 1, opacity: 0.7 }}
      animate={{ scale: 1.7, opacity: 0 }}
      transition={{ duration: 0.7, ease: "easeOut" }}
    />
  ) : null;
}

// The five steps of a subject, drawn as a route. Wide spaces get the
// winding version, narrow ones a straight line down the page.
// A step finished since the path was last on screen celebrates: its check
// pops in, then the line is drawn on to the next step. `id` (the subject's)
// makes that work across pages.
function LearningPath({ id, stages, currentKey, onSelect, label = "Learning path" }) {
  const still = useReducedMotion();
  const clipId = useId();
  const [ownKey] = useState(() => Symbol("path"));
  const key = id ?? ownKey;

  // Read once per completion: what animates only uses it as it appears
  const seen = lastSeen.get(key);
  const isNew = (stage) => !still && Boolean(seen) && stage.done && !seen.has(stage.key);
  const doneKeys = stages.filter((stage) => stage.done).map((stage) => stage.key).join();

  useEffect(() => {
    lastSeen.set(key, new Set(doneKeys.split(",")));
  }, [key, doneKeys]);

  const statusOf = (stage) => (stage.key === currentKey ? "current" : stage.done ? "done" : "ahead");

  return (
    <div className="@container">
      <ol aria-label={label} className="relative flex flex-col gap-6 @2xl:block @2xl:h-54">
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="absolute inset-0 hidden h-full w-full @2xl:block"
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
        >
          {stages.slice(0, -1).map((stage, index) => (
            <path key={stage.key} d={segment(index)} vectorEffect="non-scaling-stroke" className="stroke-step" />
          ))}

          {/* The stretched drawing rules out dashes, so a window opens over
              the coloured line instead */}
          {stages.slice(0, -1).map(
            (stage, index) =>
              stage.done && (
                <g key={stage.key}>
                  <clipPath id={`${clipId}-${stage.key}`}>
                    <m.rect
                      x={nodeX(index) - 10}
                      y="0"
                      height={HEIGHT}
                      initial={{ width: isNew(stage) ? 0 : WIDTH * 0.2 + 20 }}
                      animate={{ width: WIDTH * 0.2 + 20 }}
                      transition={isNew(stage) ? DRAW : NOW}
                    />
                  </clipPath>
                  <path
                    d={segment(index)}
                    vectorEffect="non-scaling-stroke"
                    clipPath={`url(#${clipId}-${stage.key})`}
                    className="stroke-subject"
                  />
                </g>
              )
          )}
        </svg>

        {stages.map((stage, index) => {
          const status = statusOf(stage);
          const Icon = stage.icon;

          return (
            <li
              key={stage.key}
              style={{ "--x": `${nodeX(index) / 10}%`, "--y": `${NODE_Y[index] - 36}px` }}
              className="relative @2xl:absolute @2xl:left-(--x) @2xl:top-(--y) @2xl:w-40 @2xl:-translate-x-1/2"
            >
              {index < stages.length - 1 && (
                <span aria-hidden="true" className="absolute left-[31px] top-16 h-7 w-2.5 bg-step @2xl:hidden">
                  {stage.done && (
                    <m.span
                      className="block h-full origin-top bg-subject"
                      initial={isNew(stage) ? { scaleY: 0 } : false}
                      animate={{ scaleY: 1 }}
                      transition={DRAW}
                    />
                  )}
                </span>
              )}

              <button
                type="button"
                onClick={() => onSelect(stage)}
                aria-current={status === "current" ? "step" : undefined}
                className="group flex w-full items-center gap-5 rounded-2xl text-left @2xl:flex-col @2xl:gap-3 @2xl:text-center"
              >
                <span className="relative flex h-18 w-18 shrink-0">
                  {status === "done" && <Burst play={isNew(stage)} />}
                  {status === "current" && (
                    <m.span
                      aria-hidden="true"
                      className="absolute -inset-2 rounded-full border-4 border-marker"
                      animate={{ scale: [1, 1.1, 1], opacity: [0.9, 0.35, 0.9] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                    />
                  )}
                  <span
                    className={`relative flex h-full w-full items-center justify-center rounded-full transition-[translate,box-shadow] duration-100 group-hover:-translate-y-0.5 group-active:translate-y-1 group-active:shadow-none ${NODE_STYLE[status]}`}
                  >
                    {status === "done" ? (
                      <m.span
                        initial={isNew(stage) ? { scale: 0, rotate: -50 } : false}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 420, damping: 13 }}
                      >
                        <Check size={30} strokeWidth={3.5} />
                      </m.span>
                    ) : (
                      <Icon size={28} strokeWidth={2.2} />
                    )}
                  </span>
                </span>

                <span className="min-w-0">
                  <span className="block font-display text-lg font-bold leading-tight">{stage.label}</span>
                  {stage.detail && <span className="block text-sm text-foreground-soft">{stage.detail}</span>}
                  <span className="sr-only">{{ done: "Done", current: "Current step", ahead: "Still to do" }[status]}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default LearningPath;
