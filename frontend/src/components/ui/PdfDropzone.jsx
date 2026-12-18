import { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { CheckCircle2, FileText, UploadCloud, X } from "lucide-react";

import TactileButton from "./TactileButton";

// What the backend does with an upload, in order. The request has no
// progress events, so these advance on a timer and hold on the last.
const STAGES = [
  "Uploading PDF...",
  "Extracting text from every page...",
  "Creating embeddings for AI search...",
];

// Same as MAX_UPLOAD_MB on the backend, which has the final say. Checked
// here too so nobody waits for an upload that will be refused.
const MAX_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB) || 20;

function isPdf(file) {
  return (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  );
}

function formatSize(bytes) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// Tactile drop target for lecture PDFs: drag a file in or click to
// browse, then upload with live progress feedback.
//
// onUpload(file) must resolve to true on success (the zone then
// clears and shows a confirmation) or false on failure (the file
// stays selected so the user can retry). Extra controls, such as a
// subject picker, go in `children`. `compact` lays it out as a low strip.
function PdfDropzone({ onUpload, disabled = false, compact = false, children, idleHint = "Text is extracted and indexed so the AI can cite it." }) {
  const inputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [stage, setStage] = useState(0);
  const [localError, setLocalError] = useState("");
  const [uploadedName, setUploadedName] = useState("");

  const inactive = disabled || uploading;

  useEffect(() => {
    if (!uploading) {
      return undefined;
    }

    const timer = setInterval(() => {
      setStage((current) => Math.min(current + 1, STAGES.length - 1));
    }, 2600);

    return () => clearInterval(timer);
  }, [uploading]);

  useEffect(() => {
    if (!uploadedName) {
      return undefined;
    }

    const timer = setTimeout(() => setUploadedName(""), 3200);

    return () => clearTimeout(timer);
  }, [uploadedName]);

  function choose(candidate) {
    setUploadedName("");

    if (!candidate) {
      return;
    }

    if (!isPdf(candidate)) {
      setFile(null);
      setLocalError(`"${candidate.name}" isn't a PDF. Please choose a .pdf file.`);
      return;
    }

    if (candidate.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setFile(null);
      setLocalError(`"${candidate.name}" is ${formatSize(candidate.size)}. The maximum size is ${MAX_UPLOAD_MB} MB.`);
      return;
    }

    setLocalError("");
    setFile(candidate);
  }

  function clearFile() {
    setFile(null);
    setLocalError("");

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  async function handleUpload() {
    if (!file || inactive) {
      return;
    }

    setStage(0);
    setUploading(true);

    const ok = await onUpload(file);

    setUploading(false);

    if (ok) {
      setUploadedName(file.name);
      clearFile();
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);

    if (!inactive) {
      choose(event.dataTransfer.files?.[0]);
    }
  }

  return (
    <div>
      <label
        onDragOver={(event) => {
          event.preventDefault();

          if (!inactive) {
            setDragging(true);
          }
        }}
        onDragLeave={(event) => {
          // Moving over the text inside isn't leaving
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setDragging(false);
          }
        }}
        onDrop={handleDrop}
        className={`group relative flex cursor-pointer items-center justify-center overflow-hidden rounded-[1.25rem] border-2 border-dashed transition has-[input:focus-visible]:ring-4 has-[input:focus-visible]:ring-brand-400/40 ${
          compact ? "gap-4 p-4 text-left sm:justify-start sm:gap-5 sm:p-5" : "flex-col px-5 py-12 text-center"
        } ${
          dragging
            ? "scale-[1.01] border-brand-400 bg-brand-500/12"
            : "border-step-edge hover:border-brand-400 hover:bg-brand-500/5"
        } ${inactive ? "pointer-events-none opacity-70" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          onChange={(event) => choose(event.target.files?.[0])}
          disabled={inactive}
          className="sr-only"
        />

        <m.span
          animate={dragging ? { y: -6, scale: 1.1 } : { y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 380, damping: 18 }}
          className={`flex shrink-0 items-center justify-center rounded-2xl transition-colors ${compact ? "h-13 w-13" : "h-18 w-18"} ${
            dragging ? "bg-primary text-white" : "bg-brand-500/12 text-brand-500 group-hover:bg-primary group-hover:text-white"
          }`}
        >
          <UploadCloud size={compact ? 26 : 34} strokeWidth={1.8} />
        </m.span>

        <span className={`min-w-0 ${compact ? "" : "mt-5"}`}>
          <span className={`block font-display font-bold text-foreground ${compact ? "text-lg leading-snug sm:text-xl" : "text-2xl"}`}>
            {dragging ? "Drop it here" : "Drop a lecture PDF, or click to browse"}
          </span>
          <span className={`block text-foreground-soft ${compact ? "max-sm:hidden" : "mt-1"}`}>{idleHint}</span>
        </span>
      </label>

      <AnimatePresence initial={false}>
        {localError && (
          <m.p
            key="error"
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 overflow-hidden text-sm text-rose-700 dark:text-rose-400"
          >
            {localError}
          </m.p>
        )}

        {uploadedName && (
          <m.div
            key="done"
            role="status"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 300, damping: 24 }}
            className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-400"
          >
            <m.span
              initial={{ scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 400, damping: 14 }}
            >
              <CheckCircle2 size={18} />
            </m.span>
            <span className="min-w-0 truncate">{uploadedName} is ready to study.</span>
          </m.div>
        )}

        {file && (
          <m.div
            key="file"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
            className="mt-3 border-y border-hairline py-4"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-500">
                <FileText size={19} />
              </span>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {file.name}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatSize(file.size)}
                </p>
              </div>

              {!uploading && (
                <button
                  type="button"
                  onClick={clearFile}
                  aria-label="Remove selected file"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-hover hover:text-foreground"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {uploading && (
              <div className="mt-4" aria-live="polite">
                <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10">
                  <m.div
                    className="h-full w-1/3 rounded-full bg-primary"
                    initial={{ x: "-110%" }}
                    animate={{ x: "320%" }}
                    transition={{ duration: 1.3, ease: "easeInOut", repeat: Infinity }}
                  />
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  <m.p
                    key={stage}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className="mt-2 text-xs text-muted-foreground"
                  >
                    {STAGES[stage]}
                  </m.p>
                </AnimatePresence>
              </div>
            )}
          </m.div>
        )}
      </AnimatePresence>

      {(children || file) && (
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
          {children}

          <TactileButton
            icon={UploadCloud}
            onClick={handleUpload}
            loading={uploading}
            disabled={!file || disabled}
            className="sm:ml-auto"
          >
            {uploading ? "Processing..." : "Upload PDF"}
          </TactileButton>
        </div>
      )}
    </div>
  );
}

export default PdfDropzone;
