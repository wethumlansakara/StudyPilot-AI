import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

// Labelled input, with an optional leading icon and
// a show/hide toggle for passwords.
function TextField({
  id,
  label,
  icon: Icon,
  type = "text",
  hint,
  ...inputProps
}) {
  const [revealed, setRevealed] = useState(false);

  const isPassword = type === "password";
  const inputType = isPassword && revealed ? "text" : type;

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-sm font-medium text-foreground-soft"
      >
        {label}
      </label>

      <div className="group relative">
        {Icon && (
          <Icon
            size={17}
            className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-brand-500"
          />
        )}

        <input
          id={id}
          type={inputType}
          className={`w-full rounded-xl border border-border bg-surface py-4 text-foreground outline-none transition placeholder:text-muted-foreground focus:border-brand-400 focus:ring-4 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:opacity-60 ${
            Icon ? "pl-11" : "pl-4"
          } ${isPassword ? "pr-12" : "pr-4"}`}
          {...inputProps}
        />

        {isPassword && (
          <button
            type="button"
            onClick={() => setRevealed((current) => !current)}
            aria-label={revealed ? "Hide password" : "Show password"}
            className="absolute right-0.5 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-hover hover:text-foreground"
          >
            {revealed ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </div>

      {hint && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

export default TextField;
