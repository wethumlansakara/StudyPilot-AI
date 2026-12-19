import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import { Bookmark, Keyboard, LogOut, Moon, ShieldCheck, Sun, User as UserIcon } from "lucide-react";

import { openShortcuts } from "../lib/shortcuts";
import { useTheme } from "../theme/useTheme";

function initialsOf(name) {
  return (name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

// Avatar badge (with an admin shield for admins) that opens a small
// menu: profile, admin dashboard and logout.
function UserMenu({ user, placement = "down" }) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handlePointerDown(event) {
      if (!menuRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function handleLogout() {
    localStorage.removeItem("access_token");
    navigate("/login");
  }

  const initials = initialsOf(user?.name);

  return (
    <div ref={menuRef} className="relative">

      <m.button
        type="button"
        onClick={() => setOpen((current) => !current)}
        whileTap={{ scale: 0.9 }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={user ? `Account menu for ${user.name}` : "Account menu"}
        className="relative flex h-11 w-11 items-center justify-center rounded-full bg-linear-to-b from-[#ffe56e] to-[#ffd02b] text-sm font-bold text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.8),0_2px_6px_-1px_rgb(180_130_0/0.45)] transition-shadow duration-200 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.8),0_0_0_4px_rgb(255_221_74/0.35)] aria-expanded:shadow-[inset_0_1px_0_rgb(255_255_255/0.8),0_0_0_4px_rgb(255_221_74/0.35)]"
      >
        {initials || <UserIcon size={18} />}

        {user?.is_admin && (
          <span
            title="Admin"
            className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-white ring-2 ring-page"
          >
            <ShieldCheck size={11} strokeWidth={2.5} />
          </span>
        )}
      </m.button>

      <AnimatePresence>
        {open && (
          <m.div
            role="menu"
            initial={{ opacity: 0, scale: 0.92, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: -6 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className={`overlay absolute z-50 w-64 rounded-xl p-2 text-foreground ${
              placement === "up" ? "bottom-14 left-0 origin-bottom-left" : "right-0 top-14 origin-top-right"
            }`}
          >

            <div className="px-3 py-2.5">
              <p className="truncate font-semibold text-foreground">
                {user?.name || "Your account"}
              </p>

              {user?.email && (
                <p className="truncate text-xs text-muted-foreground">
                  {user.email}
                </p>
              )}

              {user?.is_admin && (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                  <ShieldCheck size={11} />
                  Admin
                </span>
              )}
            </div>

            <div className="my-1 h-px bg-border" />

            {/* On desktop these live in the sidebar */}
            <Link to="/saved-questions" viewTransition role="menuitem" onClick={() => setOpen(false)} className="flex w-full items-center gap-2.5 min-h-11 rounded-xl px-3 text-sm text-foreground-soft transition hover:bg-hover hover:text-foreground lg:hidden">
              <Bookmark size={16} />
              Saved questions
            </Link>

            <button type="button" role="menuitem" onClick={toggleTheme} className="flex w-full items-center gap-2.5 min-h-11 rounded-xl px-3 text-sm text-foreground-soft transition hover:bg-hover hover:text-foreground lg:hidden">
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
              {theme === "dark" ? "Light mode" : "Dark mode"}
            </button>

            <Link
              to="/profile"
              viewTransition
              onClick={() => setOpen(false)}
              role="menuitem"
              className="flex items-center gap-2.5 min-h-11 rounded-xl px-3 text-sm text-foreground-soft transition hover:bg-hover hover:text-foreground"
            >
              <UserIcon size={16} />
              Profile
            </Link>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                openShortcuts();
              }}
              className="hidden w-full items-center gap-2.5 min-h-11 rounded-xl px-3 text-sm text-foreground-soft transition hover:bg-hover hover:text-foreground lg:flex"
            >
              <Keyboard size={16} />
              Keyboard shortcuts
            </button>

            {user?.is_admin && (
              <Link
                to="/admin"
                viewTransition
                onClick={() => setOpen(false)}
                role="menuitem"
                className="flex items-center gap-2.5 min-h-11 rounded-xl px-3 text-sm text-foreground-soft transition hover:bg-hover hover:text-foreground"
              >
                <ShieldCheck size={16} />
                Admin dashboard
              </Link>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 min-h-11 rounded-xl px-3 text-sm text-red-500 transition hover:bg-red-500/10"
            >
              <LogOut size={16} />
              Log out
            </button>

          </m.div>
        )}
      </AnimatePresence>

    </div>
  );
}

export default UserMenu;
