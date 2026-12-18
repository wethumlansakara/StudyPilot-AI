import { useReducedMotion, useSpring } from "framer-motion";

const SPRING = { stiffness: 170, damping: 20, mass: 0.6 };

// Spread on an `m.*` element to make it lean toward the mouse, up to
// `degrees` at its edge. Its parent needs `perspective-distant`. Also tells
// the CSS where the mouse is, for light on the glass.
export function useTilt(degrees) {
  const still = useReducedMotion();
  const rotateX = useSpring(0, SPRING);
  const rotateY = useSpring(0, SPRING);

  return {
    style: { rotateX, rotateY },
    onPointerMove: (event) => {
      if (event.pointerType !== "mouse") {
        return;
      }

      const surface = event.currentTarget;
      const box = surface.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;

      surface.style.setProperty("--light-x", `${x}px`);
      surface.style.setProperty("--light-y", `${y}px`);

      if (!still) {
        rotateY.set((x / box.width - 0.5) * 2 * degrees);
        rotateX.set((0.5 - y / box.height) * 2 * degrees);
      }
    },
    onPointerLeave: () => {
      rotateX.set(0);
      rotateY.set(0);
    },
  };
}
