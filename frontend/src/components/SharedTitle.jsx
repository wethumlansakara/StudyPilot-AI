import { useViewTransitionState } from "react-router-dom";

// The name of a quiz or deck in a list. Opening the page at `to` carries it up
// into that page's header, and leaving carries it back.
function SharedTitle({ to, children }) {
  const moving = useViewTransitionState(to);

  return <span className={`block ${moving ? "shared-title" : ""}`}>{children}</span>;
}

export default SharedTitle;
