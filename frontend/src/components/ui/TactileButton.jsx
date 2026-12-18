import { m } from "framer-motion";
import { LoaderCircle } from "lucide-react";

// Filled buttons stand on a darker edge and press down into it
const PRESS = "active:translate-y-1 active:shadow-none disabled:translate-y-0";

const VARIANTS = {
  primary: `bg-primary text-white shadow-[0_4px_0_var(--color-primary-edge)] hover:brightness-110 ${PRESS}`,
  accent: `bg-marker text-ink shadow-[0_4px_0_var(--color-marker-edge)] hover:brightness-105 ${PRESS}`,
  // For use on a blue panel
  outline: "border-2 border-white/70 text-white hover:border-white hover:bg-white/10",
  secondary: `border-2 border-border bg-surface text-foreground shadow-[0_3px_0_var(--color-border)] hover:bg-hover ${PRESS}`,
  danger: `bg-rose-600 text-white shadow-[0_4px_0_#9f1239] hover:brightness-110 ${PRESS}`,
  success: `bg-emerald-700 text-white shadow-[0_4px_0_#064e3b] hover:brightness-110 ${PRESS}`,
  warning: `bg-amber-400 text-ink shadow-[0_4px_0_#b45309] hover:brightness-105 ${PRESS}`,
};

const SIZES = {
  sm: "min-h-10 rounded-xl px-4 text-sm",
  md: "min-h-12 rounded-2xl px-6 text-[15px]",
  lg: "min-h-14 rounded-2xl px-8 text-lg",
};

const ICON_SIZES = { sm: 15, md: 17, lg: 19 };

// The app's button. Pass `href` to render it as a link instead.
function TactileButton({
  children,
  icon: Icon,
  variant = "primary",
  size = "md",
  type = "button",
  href,
  loading = false,
  disabled = false,
  fullWidth = false,
  className = "",
  ...rest
}) {
  const Component = href ? m.a : m.button;

  return (
    <Component
      {...(href ? { href } : { type, disabled: disabled || loading })}
      aria-busy={loading || undefined}
      className={`inline-flex select-none items-center justify-center gap-2 font-bold transition-[translate,box-shadow,filter,background-color] duration-100 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size]} ${fullWidth ? "w-full" : ""} ${className}`}
      {...rest}
    >
      {loading ? (
        <LoaderCircle size={ICON_SIZES[size]} className="animate-spin" />
      ) : (
        Icon && <Icon size={ICON_SIZES[size]} className="shrink-0" />
      )}
      <span>{children}</span>
    </Component>
  );
}

export default TactileButton;
