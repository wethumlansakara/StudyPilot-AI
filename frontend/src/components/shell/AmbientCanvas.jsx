import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

import { useIntroOpen } from "../../lib/intro";
import { useTheme } from "../../theme/useTheme";
import { createAmbientScene } from "./ambientScene";

// The living background. It is fixed behind the page and takes no space. The
// .ambient class paints a still version of it, which is what you get before
// the first frame and wherever WebGL isn't available.
function AmbientCanvas() {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const introOpen = useIntroOpen();
  const canvasRef = useRef(null);
  const still = reducedMotion || introOpen;

  useEffect(
    () => createAmbientScene(canvasRef.current, { dark: theme === "dark", still }) ?? undefined,
    [theme, still]
  );

  return <canvas ref={canvasRef} aria-hidden="true" className="ambient" />;
}

export default AmbientCanvas;
