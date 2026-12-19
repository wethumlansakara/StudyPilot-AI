import { useEffect, useImperativeHandle, useRef, useState } from "react";

import { pageImage } from "../../lib/pageImages";
import PdfIcon from "./PdfIcon";

// Sharp on any screen, and small enough to load a list of them
const WIDTH = 160;

// The first page of a PDF, fetched once it scrolls into view. Older uploads
// have no file to draw it from and keep the icon.
function PageThumb({ ref, document }) {
  const boxRef = useRef(null);
  const [src, setSrc] = useState(null);

  useImperativeHandle(ref, () => boxRef.current);

  useEffect(() => {
    if (!document.has_file) {
      return undefined;
    }

    let cancelled = false;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          pageImage(document.id, 1, WIDTH).then((url) => !cancelled && setSrc(url), () => {});
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(boxRef.current);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [document.id, document.has_file]);

  return (
    <span ref={boxRef} aria-hidden="true" className="flex h-16 w-13 shrink-0 items-center justify-center">
      {src ? (
        <img
          src={src}
          alt=""
          className="h-full w-full rounded-md border border-border bg-white object-cover object-top dark:brightness-90"
        />
      ) : (
        <PdfIcon />
      )}
    </span>
  );
}

export default PageThumb;
