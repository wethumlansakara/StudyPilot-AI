import { m } from "framer-motion";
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
  done: "bg-primary text-white shadow-[0_5px_0_var(--color-primary-edge)]",
  current: "bg-marker text-ink shadow-[0_5px_0_var(--color-marker-edge)]",
  ahead: "bg-step text-foreground-soft shadow-[0_5px_0_var(--color-step-edge)]",
};

// The five steps of a subject, drawn as a route. Wide spaces get the
// winding version, narrow ones a straight line down the page.
// `selected` overrides which step is highlighted.
function LearningPath({ stages, currentKey, onSelect, label = "Learning path" }) {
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
            <path
              key={stage.key}
              d={segment(index)}
              vectorEffect="non-scaling-stroke"
              className={stage.done ? "stroke-primary" : "stroke-step"}
            />
          ))}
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
                <span
                  aria-hidden="true"
                  className={`absolute left-[31px] top-16 h-7 w-2.5 @2xl:hidden ${stage.done ? "bg-primary" : "bg-step"}`}
                />
              )}

              <button
                type="button"
                onClick={() => onSelect(stage)}
                aria-current={status === "current" ? "step" : undefined}
                className="group flex w-full items-center gap-5 rounded-2xl text-left @2xl:flex-col @2xl:gap-3 @2xl:text-center"
              >
                <span className="relative flex h-18 w-18 shrink-0">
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
                    {status === "done" ? <Check size={30} strokeWidth={3.5} /> : <Icon size={28} strokeWidth={2.2} />}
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
