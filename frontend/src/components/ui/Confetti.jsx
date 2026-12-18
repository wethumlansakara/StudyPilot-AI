import { m, useReducedMotion } from "framer-motion";

const COLORS = ["#2257f0", "#ffdd4a", "#10b981", "#6f9dff", "#f43f5e"];

// Fixed pattern: thrown out in a ring, then pulled down
const PIECES = Array.from({ length: 36 }, (_, index) => {
  const angle = (index / 36) * Math.PI * 2;
  const reach = 130 + (index % 4) * 42;

  return {
    color: COLORS[index % COLORS.length],
    x: Math.cos(angle) * reach,
    y: Math.sin(angle) * reach - 50,
    spin: (index % 2 ? 1 : -1) * (240 + (index % 5) * 60),
    shape: index % 3 === 0 ? "rounded-full" : "rounded-[2px]",
  };
});

// One burst from the middle of the nearest positioned parent
function Confetti() {
  if (useReducedMotion()) {
    return null;
  }

  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-10">
      {PIECES.map((piece, index) => (
        <m.span
          key={index}
          className={`absolute -ml-1 h-3 w-2 ${piece.shape}`}
          style={{ backgroundColor: piece.color }}
          initial={{ x: 0, y: 0, opacity: 0, scale: 0.3 }}
          animate={{
            x: [0, piece.x, piece.x * 1.12],
            y: [0, piece.y, piece.y + 190],
            rotate: [0, piece.spin, piece.spin * 1.6],
            opacity: [0, 1, 0],
            scale: [0.3, 1, 0.9],
          }}
          transition={{ duration: 1.9, times: [0, 0.35, 1], ease: ["easeOut", "easeIn"], delay: 0.3 }}
        />
      ))}
    </div>
  );
}

export default Confetti;
