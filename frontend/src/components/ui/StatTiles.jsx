import AnimatedNumber from "./AnimatedNumber";
import "./statTiles.css";

// Three or four headline numbers in a line. Numbers count up once; null or
// undefined shows a dash.
function StatTiles({ items, className = "" }) {
  return (
    <dl className={`metrics metrics-${items.length} ${className}`}>
      {items.map(({ label, value, suffix, caption, icon: Icon, tone = "" }) => (
        <div key={label} className="flex flex-col">
          <dt className="flex items-center justify-between gap-2 text-[15px] font-medium text-foreground-soft">
            {label}
            {Icon && <Icon size={18} className="shrink-0 text-brand-500" />}
          </dt>
          <dd className={`mt-2 font-display text-3xl font-bold tabular-nums sm:text-4xl ${tone}`}>
            {value === null || value === undefined ? (
              "—"
            ) : typeof value === "number" ? (
              <AnimatedNumber id={`stat:${label}`} value={value} suffix={suffix} />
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
