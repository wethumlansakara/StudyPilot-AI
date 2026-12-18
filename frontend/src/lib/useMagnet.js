import { useMotionValue, useReducedMotion, useSpring } from "framer-motion";

const SPRING = { stiffness: 260, damping: 18, mass: 0.5 };

// Spread on an `m.*` element to make it lean toward the mouse. `pull` is
// how much of the distance from its centre it covers.
export function useMagnet(pull) {
  const still = useReducedMotion();
  const pullX = useMotionValue(0);
  const pullY = useMotionValue(0);
  const x = useSpring(pullX, SPRING);
  const y = useSpring(pullY, SPRING);

  return {
    style: { x, y },
    onPointerMove: (event) => {
      if (still || event.pointerType !== "mouse") {
        return;
      }

      const box = event.currentTarget.getBoundingClientRect();

      pullX.set((event.clientX - box.left - box.width / 2) * pull);
      pullY.set((event.clientY - box.top - box.height / 2) * pull);
    },
    onPointerLeave: () => {
      pullX.set(0);
      pullY.set(0);
    },
  };
}
