import { m } from "framer-motion";
import { LoaderCircle } from "lucide-react";

import "./buttons.css";

const VARIANTS = {
  primary: "btn btn-primary text-white",
  accent: "btn btn-accent text-ink",
  secondary: "btn btn-secondary text-foreground",
  danger: "btn btn-danger text-white",
  success: "btn btn-success text-white",
  warning: "btn btn-warning text-ink",
  // For use on a blue panel
  outline: "border-2 border-white/70 text-white transition-colors hover:border-white hover:bg-white/10",
};

const PRESS = { scale: 0.98 };
const SPRING = { type: "spring", stiffness: 520, damping: 22 };

const SIZES = {
  sm: "min-h-11 rounded-xl px-4 text-sm",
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
      whileTap={disabled || loading ? undefined : PRESS}
      transition={SPRING}
      className={`inline-flex select-none items-center justify-center gap-2 font-bold disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant] || VARIANTS.primary} ${SIZES[size]} ${fullWidth ? "w-full" : ""} ${className}`}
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
