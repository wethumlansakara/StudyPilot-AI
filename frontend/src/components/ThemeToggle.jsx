import { AnimatePresence, m } from "framer-motion";
import { Moon, Sun } from "lucide-react";

import { useTheme } from "../theme/useTheme";

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  const label =
    theme === "dark"
      ? "Switch to light mode"
      : "Switch to dark mode";

  return (
    <m.button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      whileTap={{ scale: 0.88 }}
      className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full transition-colors hover:bg-current/10"
    >
      <AnimatePresence mode="wait" initial={false}>
        <m.span
          key={theme}
          initial={{ rotate: -90, scale: 0.5, opacity: 0 }}
          animate={{ rotate: 0, scale: 1, opacity: 1 }}
          exit={{ rotate: 90, scale: 0.5, opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="flex"
        >
          {theme === "dark" ? (
            <Sun size={18} />
          ) : (
            <Moon size={18} />
          )}
        </m.span>
      </AnimatePresence>
    </m.button>
  );
}

export default ThemeToggle;
