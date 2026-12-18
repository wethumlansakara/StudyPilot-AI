import { m } from "framer-motion";

import { useTilt } from "../../lib/useTilt";
import "./glass.css";

// A pane of glass that leans toward the mouse, with light on it that
// follows and a beam round the rim on hover. Put a stretched link or button
// inside to make the whole pane clickable. `accent` is a CSS colour.
function TiltCard3D({ accent, className = "", children }) {
  const { style, ...tilt } = useTilt(4);

  return (
    <div className="h-full perspective-distant">
      <m.div {...tilt} style={{ ...style, "--accent": accent }} className={`glass-tile h-full ${className}`}>
        {children}
      </m.div>
    </div>
  );
}

export default TiltCard3D;
