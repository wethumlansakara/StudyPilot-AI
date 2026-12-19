import { useState } from "react";
import { AnimatePresence, m, useMotionValueEvent } from "framer-motion";
import { Flame, Play } from "lucide-react";

import TactileButton from "../ui/TactileButton";

// How far the top of the page has to be gone, by then with its own button
const GONE = 0.94;

const SLIDE = { type: "spring", stiffness: 380, damping: 36 };

function MasteryPill({ percent }) {
  return (
    <p className="flex items-center gap-2">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6 -rotate-90 text-brand-500">
        <circle cx="12" cy="12" r="9.5" fill="none" stroke="var(--color-step)" strokeWidth="3.5" />
        {percent > 0 && (
          <circle
            cx="12"
            cy="12"
            r="9.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${percent} 100`}
          />
        )}
      </svg>
      <span className="font-display text-lg font-bold tabular-nums">{Math.round(percent)}%</span>
      <span className="text-sm text-foreground-soft max-sm:sr-only">mastery</span>
    </p>
  );
}

// What matters from the top of the dashboard, once that has scrolled away.
// It isn't on the page at all before then, so Tab never lands on it unseen.
function MiniHeader({ progress, mastery, streak, next, onContinue, disabled }) {
  const [shown, setShown] = useState(() => progress.get() > GONE);

  useMotionValueEvent(progress, "change", (value) => setShown(value > GONE));

  return (
    <AnimatePresence>
      {shown && (
        <m.aside
          aria-label="At a glance"
          initial={{ opacity: 0, y: -60 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -60 }}
          transition={SLIDE}
          className="mini-header dock fixed inset-x-0 top-15 z-20 border-b lg:left-(--sidebar-width) lg:top-0"
        >
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:gap-5 sm:px-8">
            {mastery !== null && <MasteryPill percent={mastery} />}
            <p className="flex items-center gap-1.5">
              <Flame size={18} aria-hidden="true" className={streak > 0 ? "text-orange-500" : "text-muted-foreground"} />
              <span className="font-display text-lg font-bold tabular-nums">{streak}</span>
              <span className="text-sm text-foreground-soft max-sm:sr-only">day streak</span>
            </p>
            <p className="min-w-0 flex-1 truncate text-right text-sm text-foreground-soft">
              <span className="max-md:hidden">{next}</span>
            </p>
            <TactileButton size="sm" icon={Play} onClick={onContinue} disabled={disabled} className="shrink-0 whitespace-nowrap">
              Continue<span className="max-sm:hidden"> studying</span>
            </TactileButton>
          </div>
        </m.aside>
      )}
    </AnimatePresence>
  );
}

export default MiniHeader;
