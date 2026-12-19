import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { m, useIsPresent, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, ExternalLink, Quote, X, ZoomIn, ZoomOut } from "lucide-react";

import { getDocumentFileUrl, getDocumentPage, locatePassage } from "../api/api";
import { pageImage } from "../lib/pageImages";
import Alert from "./ui/Alert";
import IconButton from "./ui/IconButton";
import PdfIcon from "./ui/PdfIcon";
import { Bone } from "./ui/Skeletons";
import { isTypingTarget } from "./ui/helpers";

const PANEL_SPRING = { type: "spring", stiffness: 260, damping: 32 };

// Split `text` around the first occurrence of the cited snippet (or,
// failing that, its opening words) so the passage can be highlighted.
function splitAroundSnippet(text, snippet) {
  if (!text || !snippet) {
    return null;
  }

  for (const needle of [snippet.trim(), snippet.trim().slice(0, 120)]) {
    const index = needle ? text.indexOf(needle) : -1;

    if (index !== -1) {
      return {
        before: text.slice(0, index),
        match: text.slice(index, index + needle.length),
        after: text.slice(index + needle.length),
      };
    }
  }

  return null;
}

// Sharp when zoomed in, on any screen
const PAGE_WIDTH = 1600;

// A page of the original, with the cited passage marked on it. `text` is what
// it says, for screen readers.
function PagePicture({ documentId, filename, page, totalPages, snippet, text, zoomed, onMissed }) {
  const [src, setSrc] = useState(null);
  const [boxes, setBoxes] = useState([]);
  const [error, setError] = useState("");
  const [reloads, setReloads] = useState(0);
  const markRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    pageImage(documentId, page, PAGE_WIDTH).then(
      (url) => {
        if (cancelled) return;

        setSrc(url);

        // So turning the page is instant
        if (page < totalPages) {
          pageImage(documentId, page + 1, PAGE_WIDTH).catch(() => {});
        }
      },
      (err) => !cancelled && setError(err.message)
    );

    return () => {
      cancelled = true;
    };
  }, [documentId, page, totalPages, reloads]);

  useEffect(() => {
    if (!snippet) {
      return undefined;
    }

    let cancelled = false;

    locatePassage(documentId, page, snippet)
      .catch(() => [])
      .then((found) => {
        if (!cancelled) {
          setBoxes(found);
          onMissed(found.length === 0);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [documentId, page, snippet, onMissed]);

  // Once both are there, go to the passage
  useEffect(() => {
    if (src && boxes.length > 0) {
      markRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [src, boxes]);

  if (error) {
    return (
      <Alert
        onRetry={() => {
          setError("");
          setReloads((count) => count + 1);
        }}
      >
        {error}
      </Alert>
    );
  }

  return (
    <div
      tabIndex={0}
      aria-label={`Page ${page} of ${filename}`}
      className="h-full overflow-auto overscroll-contain rounded-xl border border-border bg-surface outline-none focus-visible:ring-4 focus-visible:ring-brand-400/40"
    >
      <p className="sr-only">{text}</p>

      {src ? (
        <div className={`relative ${zoomed ? "w-[180%]" : ""}`}>
          <img src={src} alt="" className="block w-full bg-white dark:brightness-90" />
          {boxes.map((box, index) => (
            <span
              key={index}
              ref={index === 0 ? markRef : undefined}
              aria-hidden="true"
              className="absolute rounded-sm bg-marker/65 mix-blend-multiply"
              style={{
                left: `${box.x * 100}%`,
                top: `${box.y * 100}%`,
                width: `${box.width * 100}%`,
                height: `${box.height * 100}%`,
              }}
            />
          ))}
        </div>
      ) : (
        <PageBones />
      )}
    </div>
  );
}

function PageBones() {
  return (
    <div className="p-6 sm:p-10" aria-busy="true">
      <Bone className="h-8 w-3/5" />
      {["w-full", "w-11/12", "w-full", "w-4/5", "w-full", "w-2/3"].map((width, index) => (
        <Bone key={index} className={`mt-5 h-4 ${width}`} />
      ))}
    </div>
  );
}

// Everything that belongs to one citation. Rendered with
// key={`${document_id}:${page}`} so each citation starts fresh,
// while the sliding panel around it stays put.
function CitationBody({ citation, onClose, iconRef, iconHidden }) {
  const documentId = citation.document_id;

  // "pdf" with a stored original, or "text" for older uploads without one
  const [mode, setMode] = useState("loading");
  const [fileError, setFileError] = useState("");
  const [zoomed, setZoomed] = useState(false);
  // The passage couldn't be marked on the page itself
  const [missed, setMissed] = useState(false);

  const [page, setPage] = useState(citation.page);
  const [pageInput, setPageInput] = useState(String(citation.page));
  const [totalPages, setTotalPages] = useState(null);

  const [pageText, setPageText] = useState("");
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const highlightRef = useRef(null);

  // What the page says, how many there are and whether the original is kept
  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      setPageLoading(true);
      setPageText("");

      try {
        const data = await getDocumentPage(documentId, page);

        if (cancelled) {
          return;
        }

        setPageText(data.text);
        setTotalPages(data.total_pages);
        setMode(data.has_file ? "pdf" : "text");
        setPageError("");
      } catch (err) {
        if (!cancelled) {
          setPageError(err.message || "Could not load this page.");
        }
      } finally {
        if (!cancelled) {
          setPageLoading(false);
        }
      }
    }

    loadPage();

    return () => {
      cancelled = true;
    };
  }, [documentId, page]);

  // The whole PDF is only fetched for this. The tab has to open right at the
  // click, or the browser blocks it.
  async function openOriginal() {
    const tab = window.open("", "_blank");

    setFileError("");

    try {
      const url = await getDocumentFileUrl(documentId);

      if (tab) {
        tab.location = `${url}#page=${page}`;
      }

      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      tab?.close();
      setFileError(err.message || "Could not load the PDF.");
    }
  }

  const onCitedPage = page === citation.page;

  const highlighted =
    mode === "text" && onCitedPage
      ? splitAroundSnippet(pageText, citation.snippet)
      : null;

  useEffect(() => {
    highlightRef.current?.scrollIntoView({
      block: "center",
      behavior: "smooth",
    });
  }, [highlighted?.match]);

  function goToPage(target) {
    const max = totalPages || target;
    const next = Math.min(Math.max(1, target), max);

    setPage(next);
    setPageInput(String(next));
  }

  // ← and → turn the page, unless something else on screen uses them
  useEffect(() => {
    function handleKeyDown(event) {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];

      if (step && !isTypingTarget(event.target) && !event.target.closest?.('[role="tablist"]')) {
        event.preventDefault();
        goToPage(page + step);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  function handlePageSubmit(event) {
    event.preventDefault();

    const target = Number.parseInt(pageInput, 10);

    if (Number.isNaN(target)) {
      setPageInput(String(page));
    } else {
      goToPage(target);
    }
  }

  return (
    <>
      {/* Header */}
      <div className="relative z-10 border-b border-border bg-surface px-3 pb-2 pt-3 sm:px-4">
        <div className="flex items-center gap-1">
          <PdfIcon ref={iconRef} className={iconHidden ? "invisible" : ""} />
          <div className="min-w-0 flex-1 pl-2">
            <p className="truncate font-display text-lg font-bold leading-tight">{citation.filename}</p>
            <p className="text-sm text-muted-foreground">
              {mode === "pdf" ? "Original PDF" : mode === "text" ? "Text from the page" : pageError ? "Couldn't be opened" : "Opening..."}
            </p>
          </div>

          {mode === "pdf" && (
            <>
              <IconButton icon={zoomed ? ZoomOut : ZoomIn} label={zoomed ? "Fit to width" : "Zoom in"} onClick={() => setZoomed(!zoomed)} />
              <IconButton icon={ExternalLink} label="Open in a new tab" onClick={openOriginal} />
            </>
          )}
          <IconButton icon={X} size={20} label="Close (Esc)" onClick={onClose} />
        </div>

        {/* Page controls */}
        <div className="mt-1 flex items-center gap-1">
          <IconButton icon={ChevronLeft} size={21} label="Previous page (←)" onClick={() => goToPage(page - 1)} disabled={page <= 1} />

          <form
            onSubmit={handlePageSubmit}
            className="flex items-center gap-2 text-[15px] tabular-nums text-foreground-soft"
          >
            <label htmlFor="citation-page-input">Page</label>

            <input
              id="citation-page-input"
              type="number"
              min={1}
              max={totalPages || undefined}
              value={pageInput}
              onChange={(event) => setPageInput(event.target.value)}
              onBlur={handlePageSubmit}
              className="h-11 w-13 rounded-lg border border-border bg-surface text-center font-semibold text-foreground outline-none [appearance:textfield] focus:border-brand-400 focus:ring-4 focus:ring-brand-400/25 [&::-webkit-inner-spin-button]:appearance-none"
            />

            {totalPages && <span>of {totalPages}</span>}
          </form>

          <IconButton
            icon={ChevronRight}
            size={21}
            label="Next page (→)"
            onClick={() => goToPage(page + 1)}
            disabled={totalPages !== null && page >= totalPages}
          />

          {!onCitedPage && citation.snippet && (
            <button
              type="button"
              onClick={() => goToPage(citation.page)}
              className="ml-auto h-11 rounded-full bg-marker px-3.5 text-sm font-semibold text-ink transition hover:brightness-105"
            >
              Back to page {citation.page}
            </button>
          )}
        </div>
      </div>

      {/* Cited passage, when it couldn't be marked on the page */}
      {mode === "pdf" && onCitedPage && missed && (
        <m.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={PANEL_SPRING}
          className="mx-3 mt-3 flex gap-3 rounded-xl border-2 border-marker bg-surface p-3.5 shadow-[0_0_0_4px_rgb(255_221_74/0.25)]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-marker text-ink">
            <Quote size={16} />
          </span>
          <div className="min-w-0">
            <p className="font-semibold leading-tight">The answer used this passage</p>
            <p className="mt-1 max-h-24 overflow-y-auto text-[15px] leading-relaxed text-foreground-soft">
              {citation.snippet}
            </p>
          </div>
        </m.div>
      )}

      {/* Body */}
      <div className="flex min-h-0 flex-1 flex-col p-3 [&>:last-child]:min-h-0 [&>:last-child]:flex-1">
        {fileError && <Alert onDismiss={() => setFileError("")} className="mb-3">{fileError}</Alert>}

        {mode === "loading" &&
          (pageError ? (
            <Alert>{pageError}</Alert>
          ) : (
            <div className="h-full rounded-xl border border-border bg-surface">
              <PageBones />
            </div>
          ))}

        {mode === "pdf" && (
          <PagePicture
            key={page}
            documentId={documentId}
            filename={citation.filename}
            page={page}
            totalPages={totalPages}
            snippet={onCitedPage ? citation.snippet : null}
            text={pageText}
            zoomed={zoomed}
            onMissed={setMissed}
          />
        )}

        {mode === "text" && (
          <div className="h-full overflow-y-auto rounded-xl border border-border bg-surface p-5 sm:p-8">

            <p className="mb-6 text-sm text-muted-foreground">
              The original PDF isn't stored for this older upload, so this is the text extracted from the page. Re-upload it to see the original layout.
            </p>

            {pageLoading ? (
              <p className="text-sm text-muted-foreground">
                Loading page...
              </p>
            ) : pageError ? (
              <Alert>{pageError}</Alert>
            ) : !pageText ? (
              <p className="text-sm text-muted-foreground">
                No text could be extracted from this page.
              </p>
            ) : (
              <p className="max-w-[70ch] whitespace-pre-wrap leading-relaxed text-foreground-soft">
                {highlighted ? (
                  <>
                    {highlighted.before}
                    <mark
                      ref={highlightRef}
                      className="bg-marker px-0.5 text-ink"
                    >
                      {highlighted.match}
                    </mark>
                    {highlighted.after}
                  </>
                ) : (
                  pageText
                )}
              </p>
            )}

          </div>
        )}

      </div>
    </>
  );
}

// Carries the PDF's icon from its row in the list to the viewer's header
function FlyingIcon({ from, panelRef, targetRef, onLanded }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    // Where the header will be once the panel has slid in
    const panel = panelRef.current;
    const target = targetRef.current.getBoundingClientRect();
    const edge = panel.getBoundingClientRect();
    const x = panel.offsetLeft + target.left - edge.left;
    const y = target.top - edge.top;

    const flight = ref.current.animate(
      [
        { transform: `translate(${from.left}px, ${from.top}px)` },
        { transform: `translate(${x}px, ${y}px)` },
      ],
      { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
    );

    flight.onfinish = onLanded;

    return () => flight.cancel();
  }, [from, panelRef, targetRef, onLanded]);

  return <PdfIcon ref={ref} className="pointer-events-none fixed left-0 top-0 z-50" />;
}

// Side-by-side source viewer. Render it inside <AnimatePresence> so
// it can spring out when closed. `citation.from` is where its icon was on
// screen, if it was opened from a list.
function CitationViewer({ citation, onClose }) {
  const isPresent = useIsPresent();
  const still = useReducedMotion();

  const panelRef = useRef(null);
  const iconRef = useRef(null);
  const [landed, setLanded] = useState(null);
  const flying = isPresent && !still && citation.from && landed !== citation.from;
  const land = useCallback(() => setLanded(citation.from), [citation.from]);

  // Desktop: reflow the page so chat and PDF sit side by side. The
  // class goes as soon as the panel starts closing, so the page
  // slides back alongside it.
  useEffect(() => {
    document.body.classList.toggle("citation-viewer-open", isPresent);

    return () => {
      document.body.classList.remove("citation-viewer-open");
    };
  }, [isPresent]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <>
      {/* Mobile backdrop */}
      <m.div
        className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
        onClick={onClose}
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />

      <m.aside
        ref={panelRef}
        role="dialog"
        aria-label={`Source: ${citation.filename}`}
        initial={{ x: "100%", opacity: 0.6 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: "100%", opacity: 0.6 }}
        transition={PANEL_SPRING}
        className="fixed inset-y-0 right-0 z-50 flex w-full flex-col overflow-hidden border-l border-border bg-surface-muted shadow-[var(--overlay-shadow)] lg:w-[var(--citation-viewer-width)]"
      >
        <CitationBody
          key={`${citation.document_id}:${citation.page}`}
          citation={citation}
          onClose={onClose}
          iconRef={iconRef}
          iconHidden={Boolean(flying)}
        />
      </m.aside>

      {flying && <FlyingIcon from={citation.from} panelRef={panelRef} targetRef={iconRef} onLanded={land} />}
    </>,
    document.body
  );
}

export default CitationViewer;
