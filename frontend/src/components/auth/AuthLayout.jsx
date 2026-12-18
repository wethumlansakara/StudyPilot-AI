import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useOutlet } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";

import { useTilt } from "../../lib/useTilt";
import Logo from "../Logo";
import ThemeToggle from "../ThemeToggle";
import AuthBackdrop from "./AuthBackdrop";
import { useSceneMode } from "./useSceneMode";
import "../nav.css";
import "../ui/lightSweep.css";
import "./auth.css";

const EASE = [0.22, 1, 0.36, 1];

const TABS = [
  { path: "/login", label: "Sign in", tagline: "Pick up where you left off." },
  { path: "/register", label: "Create account", tagline: "Five steps from first read to exam day." },
];

// Grows and shrinks smoothly with whatever is inside it
function AutoHeight({ children }) {
  const contentRef = useRef(null);
  const [height, setHeight] = useState("auto");

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setHeight(entry.borderBoxSize[0].blockSize));

    observer.observe(contentRef.current);

    return () => observer.disconnect();
  }, []);

  return (
    <m.div initial={false} animate={{ height }} transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
      <div ref={contentRef}>{children}</div>
    </m.div>
  );
}

function Tagline({ text }) {
  return (
    <p className="max-w-lg text-balance text-center font-display text-4xl font-bold leading-[1.08] xl:text-5xl">
      {text.split(" ").map((word, index) => (
        <span key={`${text}-${word}`}>
          <span className="rise" style={{ animationDelay: `${index * 0.06}s` }}>{word}</span>{" "}
        </span>
      ))}
    </p>
  );
}

// Shared by Login and Register, and kept mounted between them, so the 3D
// stage and the card carry on while the form inside changes. The pages get
// `signal` as outlet context to tell the scene how a submit went.
function AuthLayout() {
  const { pathname, state } = useLocation();
  const { mode, signal, listeners } = useSceneMode();
  const outlet = useOutlet(signal);
  const active = TABS.find((tab) => tab.path === pathname) || TABS[0];

  const tilt = useTilt(3.5);

  return (
    <div className="auth text-foreground">
      <AuthBackdrop mode={mode} />

      <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-5 py-4 sm:px-8 lg:px-12 lg:py-8">
        <Link to="/" aria-label="StudyPilot home">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>

      <div className="relative grid min-h-dvh grid-cols-1 lg:grid-cols-[1.1fr_1fr]">
        <div className="hidden items-end justify-center px-12 pb-[9vh] lg:flex">
          <div className="sticky bottom-[9vh]">
            <Tagline text={active.tagline} />
          </div>
        </div>

        <main className="flex flex-col items-center px-4 pb-10 pt-60 sm:px-8 lg:justify-center lg:py-24">
          <m.div
            initial={{ opacity: 0, y: 36, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, ease: EASE }}
            className="w-full max-w-md perspective-distant"
          >
            <m.div
              className="glass-card"
              data-mode={mode}
              {...tilt}
              {...listeners}
            >
              <span aria-hidden="true" className="card-halo" />
              <nav aria-label="Account" className="auth-tabs">
                {TABS.map((tab) => (
                  <Link
                    key={tab.path}
                    to={tab.path}
                    state={state}
                    aria-current={tab === active ? "page" : undefined}
                    className={`relative flex min-h-11 items-center justify-center rounded-full font-semibold transition-colors ${
                      tab === active ? "text-white" : "text-foreground-soft hover:text-foreground"
                    }`}
                  >
                    {tab === active && (
                      <m.span
                        layoutId="auth-tab"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        style={{ borderRadius: 999 }}
                        className="liquid-pill"
                      />
                    )}
                    <span className="relative">{tab.label}</span>
                  </Link>
                ))}
              </nav>

              <AutoHeight>
                <AnimatePresence mode="wait" initial={false}>
                  <m.div
                    key={active.path}
                    initial={{ opacity: 0, x: active === TABS[1] ? 36 : -36 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: active === TABS[1] ? 36 : -36 }}
                    transition={{ duration: 0.2, ease: EASE }}
                    className="px-5 pb-7 pt-6 sm:px-8 sm:pb-8"
                  >
                    {outlet}
                  </m.div>
                </AnimatePresence>
              </AutoHeight>
            </m.div>
          </m.div>
        </main>
      </div>
    </div>
  );
}

export default AuthLayout;
