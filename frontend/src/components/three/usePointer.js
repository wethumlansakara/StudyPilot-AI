import { useEffect, useRef } from "react";

// Cursor position across the window, -1..1. A canvas sits underneath
// the page's content, so it can't listen for itself.
export function usePointer() {
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    function handleMove(event) {
      pointer.current.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = 1 - (event.clientY / window.innerHeight) * 2;
    }

    window.addEventListener("pointermove", handleMove, { passive: true });

    return () => window.removeEventListener("pointermove", handleMove);
  }, []);

  return pointer;
}
