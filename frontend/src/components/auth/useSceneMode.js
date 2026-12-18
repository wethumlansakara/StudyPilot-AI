import { useCallback, useEffect, useRef, useState } from "react";

// These pass by themselves, then the scene goes back to resting
const LASTS_MS = { typing: 900, error: 1900 };

// Turns what happens in the form into one `mode` for the 3D scene:
// "idle" | "typing" | "password" | "submitting" | "success" | "error"
export function useSceneMode() {
  const [mode, setMode] = useState("idle");
  // "password" while a password field has focus, otherwise "idle"
  const resting = useRef("idle");
  const timer = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  // For the pages: signal("submitting"), signal("success"), signal("error")
  const signal = useCallback((next) => {
    clearTimeout(timer.current);
    setMode(next);

    if (LASTS_MS[next]) {
      timer.current = setTimeout(() => setMode(resting.current), LASTS_MS[next]);
    }
  }, []);

  const rest = useCallback((next) => {
    resting.current = next;
    // Focus moves during a submit too, and mustn't hide its outcome
    setMode((current) => (["submitting", "success", "error"].includes(current) ? current : next));
  }, []);

  // Spread on an element around the form
  const listeners = {
    onFocus: (event) => {
      // `type` flips when the password is shown, autocomplete doesn't
      const isPassword = event.target.autocomplete?.includes("password");

      rest(isPassword ? "password" : "idle");
    },
    onBlur: () => rest("idle"),
    onInput: () => {
      if (resting.current !== "password") {
        signal("typing");
      }
    },
  };

  return { mode, signal, listeners };
}
