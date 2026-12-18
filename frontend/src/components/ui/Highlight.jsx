import { m, useReducedMotion } from "framer-motion";

const SWEEP = { duration: 1.4, ease: "easeInOut" };

// The yellow highlighter drawn over a cited sentence, as it scrolls into view
// or, with `active`, when you say so. --highlight changes the colour.
function Highlight({ active, delay = 0, className = "", children }) {
  const still = useReducedMotion();
  const marked = { backgroundSize: "100% 100%" };
  const plain = { backgroundSize: "0% 100%" };
  const when = active === undefined ? { whileInView: marked, viewport: { once: true } } : { animate: active ? marked : plain };

  return (
    <m.mark
      initial={still ? marked : plain}
      {...when}
      transition={still ? { duration: 0 } : { ...SWEEP, delay }}
      style={{
        backgroundImage: "linear-gradient(var(--highlight, #ffdd4a), var(--highlight, #ffdd4a))",
        backgroundRepeat: "no-repeat",
      }}
      className={`box-decoration-clone bg-transparent px-0.5 ${className}`}
    >
      {children}
    </m.mark>
  );
}

export default Highlight;
