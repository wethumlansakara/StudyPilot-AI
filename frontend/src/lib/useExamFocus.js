import { useEffect } from "react";

// While an exam runs: the screen doesn't go to sleep, and the living
// background holds still (ambientScene reads data-calm)
export function useExamFocus(running) {
  useEffect(() => {
    if (!running) {
      return undefined;
    }

    let lock = null;
    let over = false;

    async function stayAwake() {
      try {
        const next = await navigator.wakeLock?.request("screen");

        if (over) {
          next?.release();
        } else {
          lock = next;
        }
      } catch {
        // Not allowed right now, for example on low battery
      }
    }

    // The browser drops the lock whenever the tab is hidden
    function handleVisibility() {
      if (document.visibilityState === "visible") {
        stayAwake();
      }
    }

    document.documentElement.toggleAttribute("data-calm", true);
    document.addEventListener("visibilitychange", handleVisibility);
    stayAwake();

    return () => {
      over = true;
      document.documentElement.toggleAttribute("data-calm", false);
      document.removeEventListener("visibilitychange", handleVisibility);
      lock?.release();
    };
  }, [running]);
}
