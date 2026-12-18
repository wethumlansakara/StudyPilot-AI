import { ChevronDown } from "lucide-react";

// Native select in the app's style. Options go in `children`.
function Select({ className = "", children, ...rest }) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <select
        className="h-12 w-full cursor-pointer appearance-none truncate rounded-xl border border-border bg-surface pl-4 pr-10 text-[15px] font-medium text-foreground outline-none transition hover:border-brand-400 focus:border-brand-400 focus:ring-4 focus:ring-brand-400/25 disabled:cursor-not-allowed disabled:opacity-50"
        {...rest}
      >
        {children}
      </select>
      <ChevronDown size={17} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}

export default Select;
