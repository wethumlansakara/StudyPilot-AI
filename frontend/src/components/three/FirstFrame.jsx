import { useRef } from "react";
import { useFrame } from "@react-three/fiber";

// Put it inside a <Canvas>: calls onReady once the scene has really been
// drawn. The canvas itself is "created" well before its first picture.
function FirstFrame({ onReady }) {
  const frames = useRef(0);

  useFrame(({ invalidate }) => {
    if (frames.current > 2) {
      return;
    }

    frames.current += 1;

    // This runs before each frame, so on the third two have been drawn
    if (frames.current > 2) {
      onReady();
    } else {
      invalidate();
    }
  });

  return null;
}

export default FirstFrame;
