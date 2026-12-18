import { useEffect } from "react";
import { m, useReducedMotion } from "framer-motion";

import { useScrollFade } from "../../lib/useScrollFade";

// A row of tabs. Where they don't all fit it scrolls sideways, fades at the
// sides that have more, and brings the active tab into view.
function TabStrip({ label, active, children }) {
  const stripRef = useScrollFade();
  const still = useReducedMotion();

  useEffect(() => {
    const strip = stripRef.current;
    const tab = strip.querySelector('[aria-selected="true"]');

    if (tab) {
      strip.scrollTo({
        left: tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2,
        behavior: still ? "auto" : "smooth",
      });
    }
  }, [active, still, stripRef]);

  return (
    <m.div
      ref={stripRef}
      layoutScroll
      role="tablist"
      aria-label={label}
      className="edge-fade relative flex gap-1 overflow-x-auto p-1.5 [scrollbar-width:none]"
    >
      {children}
    </m.div>
  );
}

export default TabStrip;
