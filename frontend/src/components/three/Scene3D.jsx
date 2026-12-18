import { Component, Suspense, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";

import { useIntroOpen } from "../../lib/intro";
import { useTheme } from "../../theme/useTheme";

function canDraw3D() {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

// If the 3D code can't load or crashes, the page must still work
class SceneBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// Shows a lazy 3D scene where the device and the visitor are up for it, and
// `fallback` everywhere else. It rests while out of sight. `onDrawn` is
// called once the scene's first frames are on screen.
function Scene3D({ scene: Scene, fallback, onDrawn, ...sceneProps }) {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const introOpen = useIntroOpen();
  const frameRef = useRef(null);
  const [supported] = useState(canDraw3D);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(true);

  function handleReady() {
    setReady(true);
    onDrawn?.();
  }

  const drawn = supported && !reducedMotion;

  useEffect(() => {
    if (!drawn) {
      return undefined;
    }

    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));

    observer.observe(frameRef.current);

    return () => observer.disconnect();
  }, [drawn]);

  if (!drawn) {
    return fallback;
  }

  return (
    <SceneBoundary fallback={fallback}>
      <div ref={frameRef} className={`h-full transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
        <Suspense fallback={null}>
          <Scene {...sceneProps} dark={theme === "dark"} paused={introOpen || !visible} onReady={handleReady} />
        </Suspense>
      </div>
    </SceneBoundary>
  );
}

export default Scene3D;
