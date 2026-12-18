import AnimatedNumber from "./AnimatedNumber";

// A row of plain figures with labels. Numbers count up; null or
// undefined shows a dash.
function Figures({ items, className = "" }) {
  return (
    <dl className={`flex flex-wrap gap-x-10 gap-y-6 sm:gap-x-14 ${className}`}>
      {items.map((item) => (
        <div key={item.label} className="flex flex-col-reverse justify-end">
          <dt className="text-sm text-foreground-soft">
            {item.label}
            {item.caption && (
              <span className="block text-xs text-muted-foreground">
                {item.caption}
              </span>
            )}
          </dt>
          <dd className={`font-display text-3xl font-bold tabular-nums sm:text-4xl ${item.tone || "text-foreground"}`}>
            {item.value === null || item.value === undefined ? (
              "—"
            ) : typeof item.value === "number" ? (
              <AnimatedNumber value={item.value} suffix={item.suffix} />
            ) : (
              item.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default Figures;
