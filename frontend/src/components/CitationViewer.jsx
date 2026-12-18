import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { m, useIsPresent } from "framer-motion";
import { ChevronLeft, ChevronRight, ExternalLink, Quote, X } from "lucide-react";

import { getDocumentFileUrl, getDocumentPage } from "../api/api";
import Alert from "./ui/Alert";
import IconButton from "./ui/IconButton";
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


// Everything that belongs to one citation. Rendered with
// key={`${document_id}:${page}`} so each citation starts fresh,
// while the sliding panel around it stays put.
function CitationBody({ citation, onClose }) {
  const documentId = citation.document_id;

  const [mode, setMode] = useState("loading"); // loading | pdf | text | error
  const [pdfUrl, setPdfUrl] = useState(null);
  const [fileError, setFileError] = useState("");

  const [page, setPage] = useState(citation.page);
  const [pageInput, setPageInput] = useState(String(citation.page));
  const [totalPages, setTotalPages] = useState(null);

  const [pageText, setPageText] = useState("");
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const highlightRef = useRef(null);

  // Load the original PDF once; older uploads have none (404), so
  // fall back to the extracted page text.
  useEffect(() => {
    let cancelled = false;
    let objectUrl = null;

    async function loadFile() {
      try {
        objectUrl = await getDocumentFileUrl(documentId);

        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }

        setPdfUrl(objectUrl);
        setMode("pdf");
      } catch (err) {
        if (cancelled) {
          return;
        }

        if (err.status === 404) {
          setMode("text");
        } else {
          setFileError(err.message || "Could not load the PDF.");
          setMode("error");
        }
      }
    }

    loadFile();

    return () => {
      cancelled = true;

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [documentId]);

  // Page text: the content in text mode, and the page count in both
  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      setPageLoading(true);

      try {
        const data = await getDocumentPage(documentId, page);

        if (cancelled) {
          return;
        }

        setPageText(data.text);
        setTotalPages(data.total_pages);
        setPageError("");
      } catch (err) {
        if (!cancelled) {
          setPageText("");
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
          <div className="min-w-0 flex-1 pl-1">
            <p className="truncate font-display text-lg font-bold leading-tight">{citation.filename}</p>
            <p className="text-sm text-muted-foreground">
              {mode === "pdf" ? "Original PDF" : mode === "text" ? "Text from the page" : "Opening..."}
            </p>
          </div>

          {pdfUrl && (
            <a
              href={`${pdfUrl}#page=${page}`}
              target="_blank"
              rel="noreferrer"
              aria-label="Open in a new tab"
              title="Open in a new tab"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/7 hover:text-foreground"
            >
              <ExternalLink size={18} />
            </a>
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
              className="h-9 w-13 rounded-lg border border-border bg-surface text-center font-semibold text-foreground outline-none [appearance:textfield] focus:border-brand-400 focus:ring-4 focus:ring-brand-400/25 [&::-webkit-inner-spin-button]:appearance-none"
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
              className="ml-auto h-9 rounded-full bg-marker px-3.5 text-sm font-semibold text-ink transition hover:brightness-105"
            >
              Back to page {citation.page}
            </button>
          )}
        </div>
      </div>

      {/* Cited passage (the PDF viewer can't highlight it itself) */}
      {mode === "pdf" && onCitedPage && citation.snippet && (
        <m.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...PANEL_SPRING, delay: 0.2 }}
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
      <div className="min-h-0 flex-1 p-3">

        {mode === "loading" && (
          <div className="flex h-full flex-col gap-3" aria-busy="true">
            <div className="h-6 w-1/3 animate-pulse rounded-lg bg-foreground/10" />
            <div className="flex-1 animate-pulse rounded-xl bg-foreground/5" />
          </div>
        )}

        {mode === "error" && (
          <Alert>{fileError}</Alert>
        )}

        {mode === "pdf" && pdfUrl && (
          <iframe
            // Remount on page change: browsers ignore a #page change
            // on an already-loaded PDF.
            key={page}
            src={`${pdfUrl}#page=${page}&navpanes=0&view=FitH`}
            title={`${citation.filename} - page ${page}`}
            className="h-full w-full rounded-xl border border-border bg-white"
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

// Side-by-side source viewer. Render it inside <AnimatePresence> so
// it can spring out when closed.
function CitationViewer({ citation, onClose }) {
  const isPresent = useIsPresent();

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
        />
      </m.aside>
    </>,
    document.body
  );
}

export default CitationViewer;
