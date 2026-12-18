import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, m, useScroll, useSpring, useTransform } from "framer-motion";
import { Menu, X } from "lucide-react";

import { useMagnet } from "../lib/useMagnet";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import TactileButton from "./ui/TactileButton";
import "./nav.css";

const NAV_ITEMS = [
  { label: "Home", path: "/" },
  { label: "About", path: "/about" },
  { label: "Contact", path: "/contact" },
];

// Leans toward the pointer, with a glow that follows it
function DockLink({ label, path, active }) {
  const magnet = useMagnet(0.16);

  return (
    <m.span {...magnet}>
      <Link
        to={path}
        aria-current={active ? "page" : undefined}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();

          event.currentTarget.style.setProperty("--glow-x", `${event.clientX - box.left}px`);
        }}
        className={`dock-link ${active ? "text-white" : "text-foreground-soft hover:text-foreground"}`}
      >
        {active && (
          <m.span
            layoutId="dock-pill"
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            style={{ borderRadius: 999 }}
            className="liquid-pill"
          />
        )}
        <span className="relative">{label}</span>
      </Link>
    </m.span>
  );
}

// Navigation for the pages outside the workspace: a glass dock that floats
// over the page and draws in as you scroll. Someone already signed in gets
// a way back in instead of the sign-up buttons.
function PublicNavbar() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  const { scrollY } = useScroll();
  // 0 at the top of the page, 1 once it has scrolled a little
  const depth = useSpring(useTransform(scrollY, [0, 180], [0, 1]), { stiffness: 220, damping: 32 });
  const maxWidth = useTransform(depth, [0, 1], [920, 780]);
  const paddingBlock = useTransform(depth, [0, 1], [10, 5]);

  const signedIn = Boolean(localStorage.getItem("access_token"));
  const items = signedIn ? NAV_ITEMS.slice(1) : NAV_ITEMS;

  return (
    // layoutRoot: the header is fixed, so scrolling mustn't move the pill
    <m.header layoutRoot className="pointer-events-none fixed inset-x-0 top-3 z-40 px-3 sm:top-4">
      <m.div
        style={{ "--depth": depth, maxWidth, paddingBlock }}
        className="liquid-glass pointer-events-auto mx-auto flex items-center justify-between gap-3 rounded-full pl-3 pr-2.5"
      >
        <Link to="/" aria-label="StudyPilot home" className="rounded-full">
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden gap-0.5 md:flex">
          {items.map((item) => (
            <DockLink key={item.path} {...item} active={item.path === pathname} />
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <ThemeToggle />

          {signedIn ? (
            <button type="button" onClick={() => navigate("/dashboard")} className="dock-cta">
              <span className="sm:hidden">Open app</span>
              <span className="max-sm:hidden">Back to studying</span>
            </button>
          ) : (
            <>
              <Link
                to="/login"
                className="hidden whitespace-nowrap rounded-full px-3 py-2 font-semibold transition-colors hover:bg-foreground/8 sm:block"
              >
                Sign in
              </Link>
              <button type="button" onClick={() => navigate("/register")} className="dock-cta max-sm:hidden">
                Get started
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-foreground/8 md:hidden"
          >
            {open ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </m.div>

      <AnimatePresence>
        {open && (
          <m.nav
            aria-label="Main"
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            style={{ "--depth": 1.4 }}
            className="liquid-glass pointer-events-auto mt-2 origin-top rounded-3xl p-3 md:hidden"
          >
            {items.map((item) => {
              const active = item.path === pathname;

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`block rounded-2xl px-4 py-3.5 font-display text-xl font-bold ${active ? "bg-primary text-white" : "active:bg-foreground/8"}`}
                >
                  {item.label}
                </Link>
              );
            })}

            {!signedIn && (
              <div className="mt-3 grid grid-cols-2 gap-3 pb-1">
                <TactileButton variant="secondary" onClick={() => navigate("/login")} fullWidth>
                  Sign in
                </TactileButton>
                <TactileButton onClick={() => navigate("/register")} fullWidth>
                  Get started
                </TactileButton>
              </div>
            )}
          </m.nav>
        )}
      </AnimatePresence>
    </m.header>
  );
}

export default PublicNavbar;
