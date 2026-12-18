import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

import { useTheme } from "../../theme/useTheme";
import { startBackdrop } from "./backdropScene";

// Fills its nearest positioned parent, behind the content. The CSS
// gradient stays visible where WebGL2 isn't available.
function HeroBackdrop() {
  const canvasRef = useRef(null);
  const { theme } = useTheme();
  const still = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const stop = startBackdrop(canvas, { dark: theme === "dark", still: Boolean(still) });

    canvas.parentElement.toggleAttribute("data-drawn", Boolean(stop));

    return () => stop?.();
  }, [theme, still]);

  return (
    <div aria-hidden="true" className="hero-backdrop">
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  );
}

export default HeroBackdrop;
