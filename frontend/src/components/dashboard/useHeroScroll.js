import { useRef } from "react";
import { useReducedMotion, useScroll, useTransform } from "framer-motion";

// The top of the dashboard sinks into the background as it scrolls away.
// `progress` is 0 until it starts to leave and 1 once it has gone. The
// greeting is higher up the page than the orbits, so it goes first.
export function useHeroScroll() {
  const ref = useRef(null);
  const still = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  // Passed on through a function, or opacity is handed to the browser's own
  // scroll timeline, which starts too early and fades the page at rest
  const progress = useTransform(scrollYProgress, (value) => value);

  const greeting = {
    y: useTransform(progress, [0, 0.5], [0, -18]),
    scale: useTransform(progress, [0, 0.5], [1, 0.93]),
    opacity: useTransform(progress, [0.06, 0.48], [1, 0.25]),
  };
  const orbits = {
    y: useTransform(progress, [0, 1], [0, -44]),
    scale: useTransform(progress, [0, 1], [1, 0.8]),
    opacity: useTransform(progress, [0.12, 0.95], [1, 0.1]),
  };

  return { ref, progress, greeting: still ? undefined : greeting, orbits: still ? undefined : orbits };
}
