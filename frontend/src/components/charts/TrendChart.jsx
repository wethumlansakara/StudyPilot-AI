import { useState } from "react";
import { m } from "framer-motion";

const TICKS = [0, 50, 100];

// Scores over time, oldest first, as one line on a 0-100 scale. `points` is
// [{ key, value, title, detail }]; `target` draws a labelled line. Every
// point can be hovered or tabbed to.
function TrendChart({ points, target, targetLabel, label }) {
  const [activeKey, setActiveKey] = useState(null);
  const placed = points.map((point, index) => ({
    ...point,
    x: points.length === 1 ? 50 : 3 + (index / (points.length - 1)) * 94,
  }));
  const line = placed.map((point, index) => `${index ? "L" : "M"}${point.x} ${100 - point.value}`).join(" ");
  const last = placed[placed.length - 1];
  const shown = placed.find((point) => point.key === activeKey) || last;

  return (
    <figure aria-label={label}>
      <figcaption className="flex min-h-12 items-baseline gap-3">
        <span className="font-display text-4xl font-bold tabular-nums">{Math.round(shown.value)}%</span>
        <span className="min-w-0 truncate text-foreground-soft">
          <span className="font-semibold text-foreground">{shown.title}</span>, {shown.detail}
        </span>
      </figcaption>

      <div className="mt-5 flex gap-3">
        <div aria-hidden="true" className="relative h-56 w-7 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
          {TICKS.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: `${tick}%` }}>{tick}</span>
          ))}
        </div>

        <div className="relative h-56 flex-1">
          {TICKS.map((tick) => (
            <span key={tick} className="absolute inset-x-0 border-t border-border" style={{ bottom: `${tick}%` }} />
          ))}
          <span className="absolute inset-x-0 border-t-2 border-dashed border-muted-foreground/60" style={{ bottom: `${target}%` }} />

          <m.svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible text-brand-500"
            initial={{ clipPath: "inset(-10% 100% -10% 0%)" }}
            whileInView={{ clipPath: "inset(-10% -2% -10% 0%)" }}
            viewport={{ once: true }}
            transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
          >
            <path d={`${line} L${last.x} 100 L${placed[0].x} 100 Z`} fill="currentColor" opacity="0.1" />
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </m.svg>

          {placed.map((point) => (
            <button
              key={point.key}
              type="button"
              aria-label={`${point.title}, ${point.detail}: ${Math.round(point.value)}%`}
              onMouseEnter={() => setActiveKey(point.key)}
              onMouseLeave={() => setActiveKey(null)}
              onFocus={() => setActiveKey(point.key)}
              onBlur={() => setActiveKey(null)}
              onClick={() => setActiveKey(point.key)}
              className="absolute flex h-8 w-8 -translate-x-1/2 translate-y-1/2 items-center justify-center rounded-full"
              style={{ left: `${point.x}%`, bottom: `${point.value}%` }}
            >
              <span
                className={`h-3 w-3 rounded-full bg-brand-500 ring-2 ring-surface transition-transform ${point.key === shown.key ? "scale-150" : ""}`}
              />
            </button>
          ))}
        </div>
      </div>

      <div aria-hidden="true" className="mt-3 flex justify-between pl-10 text-xs text-muted-foreground">
        <span>{placed[0].detail}</span>
        <span className="flex items-center gap-2">
          <span className="w-6 border-t-2 border-dashed border-muted-foreground/60" />
          {targetLabel}
        </span>
        {placed.length > 1 && <span>{last.detail}</span>}
      </div>
    </figure>
  );
}

export default TrendChart;
