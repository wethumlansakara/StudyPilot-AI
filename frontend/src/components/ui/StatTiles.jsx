import AnimatedNumber from "./AnimatedNumber";

// Headline numbers, one tile each. Numbers count up; null or undefined
// shows a dash.
function StatTiles({ items, className = "" }) {
  return (
    <dl className={`grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 ${className}`}>
      {items.map(({ label, value, suffix, caption, icon: Icon, tone = "" }) => (
        <div key={label} className="panel flex flex-col p-4 sm:p-5">
          <dt className="flex items-center justify-between gap-2 text-[15px] font-medium text-foreground-soft">
            {label}
            {Icon && <Icon size={18} className="shrink-0 text-brand-500" />}
          </dt>
          <dd className={`mt-2 font-display text-3xl font-bold tabular-nums sm:text-4xl ${tone}`}>
            {value === null || value === undefined ? (
              "—"
            ) : typeof value === "number" ? (
              <AnimatedNumber value={value} suffix={suffix} />
            ) : (
              value
            )}
          </dd>
          {caption && <dd className="mt-1 text-sm text-muted-foreground">{caption}</dd>}
        </div>
      ))}
    </dl>
  );
}

export default StatTiles;
