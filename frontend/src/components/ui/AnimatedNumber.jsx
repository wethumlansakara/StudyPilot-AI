import { useEffect, useState } from "react";
import { animate, m, useMotionValue, useReducedMotion, useTransform } from "framer-motion";

import { seenNumbers } from "../../lib/seenNumbers";

// Number that counts up to `value`. Give it an `id` if it's shown again and
// again: then it only moves when the value has changed since last time.
function AnimatedNumber({ value, id, suffix = "", decimals = 0, duration = 0.6 }) {
  const target = Number(value) || 0;
  const still = useReducedMotion();
  const [from] = useState(() => seenNumbers.get(id) ?? 0);
  const motionValue = useMotionValue(from);
  const display = useTransform(motionValue, (latest) => `${latest.toFixed(decimals)}${suffix}`);

  useEffect(() => {
    if (id) {
      seenNumbers.set(id, target);
    }

    if (still) {
      return undefined;
    }

    const controls = animate(motionValue, target, { duration, ease: [0.22, 1, 0.36, 1] });

    return () => controls.stop();
  }, [motionValue, target, id, duration, still]);

  return still ? <span>{`${target.toFixed(decimals)}${suffix}`}</span> : <m.span>{display}</m.span>;
}

export default AnimatedNumber;
