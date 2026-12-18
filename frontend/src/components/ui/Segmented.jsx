import { useId } from "react";
import { m } from "framer-motion";

// Pick one of a few options; the highlight slides to the one picked.
// `options` is [{ value, label, count? }].
function Segmented({ label, options, value, onChange, disabled = false, className = "" }) {
  const highlight = useId();

  return (
    <div role="group" aria-label={label} className={`flex rounded-xl bg-foreground/7 p-1 ${className}`}>
      {options.map((option) => {
        const active = option.value === value;

        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            disabled={disabled}
            className={`relative h-10 flex-1 whitespace-nowrap rounded-lg px-4 text-[15px] font-semibold transition-colors disabled:opacity-60 ${
              active ? "text-foreground" : "text-foreground-soft hover:text-foreground"
            }`}
          >
            {active && (
              <m.span
                layoutId={highlight}
                className="absolute inset-0 rounded-lg bg-surface shadow-[0_1px_3px_rgb(12_27_61/0.18)] dark:bg-step"
                transition={{ type: "spring", stiffness: 460, damping: 36 }}
              />
            )}
            <span className="relative">
              {option.label}
              {option.count !== undefined && <span className="ml-1.5 font-normal tabular-nums">{option.count}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default Segmented;
