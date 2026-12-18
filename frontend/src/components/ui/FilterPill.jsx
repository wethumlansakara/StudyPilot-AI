import { m } from "framer-motion";

// Filter chip with a gliding active highlight. Give every chip in one
// group the same layoutId. `dot` is an optional colour class.
function FilterPill({ active, onClick, layoutId, dot, children, count }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`relative flex h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-[15px] font-semibold transition-colors ${
        active
          ? "border-transparent text-white"
          : "border-border bg-surface text-foreground-soft hover:border-brand-400 hover:text-foreground"
      }`}
    >
      {active && (
        <m.span
          layoutId={layoutId}
          className="absolute -inset-px rounded-full bg-primary"
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
        />
      )}
      <span className="relative flex items-center gap-2">
        {dot && <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${dot} ${active ? "ring-2 ring-white" : ""}`} />}
        {children}
        {count !== undefined && (
          <span className={`text-sm font-normal tabular-nums ${active ? "text-white" : "text-muted-foreground"}`}>{count}</span>
        )}
      </span>
    </button>
  );
}

export default FilterPill;
