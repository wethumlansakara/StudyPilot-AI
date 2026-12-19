import { useEffect, useRef } from "react";

// A ref that is true while the component is on screen. Ask it after a long
// request, before moving someone who may be on another page by now.
export function useMounted() {
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  return mounted;
}
