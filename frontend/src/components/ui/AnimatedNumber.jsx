import { useEffect } from "react";
import { animate, m, useMotionValue, useTransform } from "framer-motion";

// Number that counts up from 0 to `value` with a spring.
function AnimatedNumber({ value, suffix = "", decimals = 0 }) {
  const motionValue = useMotionValue(0);
  const display = useTransform(
    motionValue,
    (latest) => `${latest.toFixed(decimals)}${suffix}`
  );

  useEffect(() => {
    const controls = animate(motionValue, Number(value) || 0, {
      type: "spring",
      stiffness: 45,
      damping: 16,
    });

    return () => controls.stop();
  }, [motionValue, value]);

  return <m.span>{display}</m.span>;
}

export default AnimatedNumber;
