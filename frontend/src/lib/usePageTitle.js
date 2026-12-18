import { useEffect } from "react";

// Names the browser tab: "Computer Networks · StudyPilot". "" is the plain
// product name, and null leaves the title to another component.
export function usePageTitle(title) {
  useEffect(() => {
    if (title !== null) {
      document.title = title ? `${title} · StudyPilot` : "StudyPilot AI";
    }
  }, [title]);
}
