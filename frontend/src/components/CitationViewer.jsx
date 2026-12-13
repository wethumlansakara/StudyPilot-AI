import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, FileText, X } from "lucide-react";

import { getDocumentFileUrl, getDocumentPage } from "../api/api";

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

// Render this component with key={`${document_id}:${page}`} so each
// citation starts with fresh state.
function CitationViewer({ citation, onClose }) {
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

  // Desktop: reflow the page so chat and PDF sit side by side
  useEffect(() => {
    document.body.classList.add("citation-viewer-open");

    return () => {
      document.body.classList.remove("citation-viewer-open");
    };
  }, []);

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

  function handlePageSubmit(event) {
    event.preventDefault();

    const target = Number.parseInt(pageInput, 10);

    if (Number.isNaN(target)) {
      setPageInput(String(page));
    } else {
      goToPage(target);
    }
  }

  return createPortal(
    <>
      {/* Mobile backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-label={`Source: ${citation.filename}`}
        className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-border bg-surface shadow-2xl lg:w-[var(--citation-viewer-width)]"
      >

        {/* Header */}
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">

          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-500">
            <FileText size={18} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {citation.filename}
            </p>

            <p className="text-xs text-muted-foreground">
              Page {page}{totalPages ? ` of ${totalPages}` : ""}
              {" · "}
              {mode === "pdf"
                ? "Original PDF"
                : mode === "text"
                ? "Extracted text"
                : ""}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close source preview"
            title="Close (Esc)"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-foreground-soft transition hover:bg-hover hover:text-foreground"
          >
            <X size={18} />
          </button>

        </div>

        {/* Page controls */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">

          <button
            type="button"
            onClick={() => goToPage(page - 1)}
            disabled={page <= 1}
            className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground-soft transition hover:bg-hover hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft size={14} />
            Prev
          </button>

          <form
            onSubmit={handlePageSubmit}
            className="flex items-center gap-2 text-xs text-muted-foreground"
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
              className="w-16 rounded-lg border border-border bg-page px-2 py-1 text-center text-foreground outline-none"
            />

            {totalPages && <span>/ {totalPages}</span>}
          </form>

          <button
            type="button"
            onClick={() => goToPage(page + 1)}
            disabled={totalPages !== null && page >= totalPages}
            className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground-soft transition hover:bg-hover hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <ChevronRight size={14} />
          </button>

        </div>

        {/* Cited passage (the PDF viewer can't highlight it itself) */}
        {mode === "pdf" && onCitedPage && citation.snippet && (
          <div className="border-b border-border bg-amber-500/10 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              Cited passage
            </p>

            <p className="mt-1 max-h-24 overflow-y-auto text-sm leading-relaxed text-foreground-soft">
              {citation.snippet}
            </p>
          </div>
        )}

        {/* Body */}
        <div className="min-h-0 flex-1">

          {mode === "loading" && (
            <p className="p-6 text-sm text-muted-foreground">
              Loading document...
            </p>
          )}

          {mode === "error" && (
            <div className="m-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
              {fileError}
            </div>
          )}

          {mode === "pdf" && pdfUrl && (
            <iframe
              // Remount on page change: browsers ignore a #page change
              // on an already-loaded PDF.
              key={page}
              src={`${pdfUrl}#page=${page}`}
              title={`${citation.filename} - page ${page}`}
              className="h-full w-full bg-white"
            />
          )}

          {mode === "text" && (
            <div className="h-full overflow-y-auto p-5">

              <p className="mb-4 rounded-lg border border-border bg-surface-muted/60 px-3 py-2 text-xs text-muted-foreground">
                The original PDF isn't stored for this older upload, so this is the text extracted from the page. Re-upload it to see the original layout.
              </p>

              {pageLoading ? (
                <p className="text-sm text-muted-foreground">
                  Loading page...
                </p>
              ) : pageError ? (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                  {pageError}
                </div>
              ) : !pageText ? (
                <p className="text-sm text-muted-foreground">
                  No text could be extracted from this page.
                </p>
              ) : (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground-soft">
                  {highlighted ? (
                    <>
                      {highlighted.before}
                      <mark
                        ref={highlightRef}
                        className="rounded bg-amber-300/50 px-0.5 text-foreground dark:bg-amber-500/30"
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

      </aside>
    </>,
    document.body
  );
}

export default CitationViewer;
