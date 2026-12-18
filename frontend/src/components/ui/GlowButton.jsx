import { m } from "framer-motion";

import { useMagnet } from "../../lib/useMagnet";
import TactileButton from "./TactileButton";

// The one main action on a marketing section: light runs round the edge
// and the button leans toward the pointer.
function GlowButton({ className = "", ...button }) {
  const magnet = useMagnet(0.18);

  return (
    <m.span {...magnet} className={`glow-button ${className}`}>
      <TactileButton size="lg" fullWidth {...button} />
    </m.span>
  );
}

export default GlowButton;
