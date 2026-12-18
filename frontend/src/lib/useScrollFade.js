import { useEffect, useRef } from "react";

// For a strip that scrolls sideways (with the `edge-fade` class): marks the
// sides that have more to show, so that they fade out.
export function useScrollFade() {
  const ref = useRef(null);

  useEffect(() => {
    const strip = ref.current;

    if (!strip) {
      return undefined;
    }

    function mark() {
      const end = strip.scrollWidth - strip.clientWidth;

      strip.toggleAttribute("data-more-before", strip.scrollLeft > 4);
      strip.toggleAttribute("data-more-after", strip.scrollLeft < end - 4);
    }

    const observer = new ResizeObserver(mark);

    // Its children too: a count turning up makes a tab wider
    [strip, ...strip.children].forEach((element) => observer.observe(element));
    strip.addEventListener("scroll", mark, { passive: true });

    return () => {
      observer.disconnect();
      strip.removeEventListener("scroll", mark);
    };
  }, []);

  return ref;
}
