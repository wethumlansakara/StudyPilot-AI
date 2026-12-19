import { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { AlertCircle, CheckCircle2, FileText, LoaderCircle, RotateCcw, UploadCloud, X } from "lucide-react";

import { plural } from "./helpers";
import IconButton from "./IconButton";
import TactileButton from "./TactileButton";

// What the backend does with an upload, in order. The request has no
// progress events, so these advance on a timer and hold on the last.
const STAGES = [
  "Uploading...",
  "Reading every page...",
  "Getting it ready for the AI tutor...",
];

// Same as MAX_UPLOAD_MB on the backend, which has the final say. Checked
// here too so nobody waits for an upload that will be refused.
const MAX_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB) || 20;

function formatSize(bytes) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// Why a file can't be uploaded at all, or null
function refusal(file) {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return "This isn't a PDF.";
  }

  return file.size > MAX_UPLOAD_MB * 1024 * 1024 ? `Too big: the most is ${MAX_UPLOAD_MB} MB.` : null;
}

let nextId = 0;

const ICONS = {
  waiting: <FileText size={19} />,
  uploading: <LoaderCircle size={19} className="animate-spin" />,
  done: <CheckCircle2 size={19} />,
  failed: <AlertCircle size={19} />,
};

const ICON_TONES = {
  waiting: "bg-foreground/7 text-foreground-soft",
  uploading: "bg-brand-500/12 text-brand-500",
  done: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  failed: "bg-rose-500/15 text-rose-700 dark:text-rose-400",
};

// The step the backend is probably at
function Stage() {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setStage((current) => Math.min(current + 1, STAGES.length - 1)), 2600);

    return () => clearInterval(timer);
  }, []);

  return STAGES[stage];
}

function FileRow({ item, busy, onRemove, onRetry }) {
  const { file, status, error, refused } = item;

  return (
    <m.li
      layout="position"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -40, transition: { duration: 0.18 } }}
      transition={{ type: "spring", stiffness: 320, damping: 30 }}
      className="relative flex items-center gap-3 overflow-hidden py-3"
    >
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${ICON_TONES[status]}`}>
        {ICONS[status]}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">{file.name}</p>
        <p className={`text-sm ${status === "failed" ? "text-rose-700 dark:text-rose-400" : "text-muted-foreground"}`}>
          {status === "failed" ? error : status === "done" ? "Ready to study" : status === "uploading" ? <Stage /> : formatSize(file.size)}
        </p>
      </div>

      {status === "failed" && !refused && (
        <button
          type="button"
          onClick={onRetry}
          disabled={busy}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-foreground-soft transition-colors hover:bg-foreground/7 hover:text-foreground disabled:opacity-40"
        >
          <RotateCcw size={15} />
          Retry
        </button>
      )}

      {status !== "uploading" && (
        <IconButton icon={X} size={16} label={`Remove ${file.name} from this list`} onClick={onRemove} />
      )}

      {status === "uploading" && (
        <m.span
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-0.5 w-1/3 bg-primary"
          animate={{ x: ["-100%", "300%"] }}
          transition={{ duration: 1.5, ease: "easeInOut", repeat: Infinity }}
        />
      )}
    </m.li>
  );
}

// Drop target for lecture PDFs: drag any number in or click to browse, then
// upload them one after another. One that fails doesn't stop the rest.
//
// onUpload(file) resolves when it worked and throws when it didn't.
// onFinished(results, failed) gets what it resolved to for each file that
// worked, and how many didn't, once they have all been tried. Extra controls, such as a subject picker, go in
// `children`. `compact` lays it out as a low strip.
function PdfDropzone({ onUpload, onFinished, disabled = false, compact = false, children, idleHint = "Text is extracted and indexed so the AI can cite it." }) {
  const inputRef = useRef(null);

  // { id, file, status: waiting | uploading | done | failed, error, refused }
  const [items, setItems] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);

  const inactive = disabled || busy;
  const waiting = items.filter((item) => item.status === "waiting");
  const doneCount = items.filter((item) => item.status === "done").length;

  // Missing the target would make the browser leave the app for the PDF
  useEffect(() => {
    const stay = (event) => event.preventDefault();

    window.addEventListener("dragover", stay);
    window.addEventListener("drop", stay);

    return () => {
      window.removeEventListener("dragover", stay);
      window.removeEventListener("drop", stay);
    };
  }, []);

  function choose(files) {
    const isListed = (file) => items.some((item) => item.status === "waiting" && item.file.name === file.name && item.file.size === file.size);

    setItems((current) => [
      // What's finished makes room for the next lot
      ...current.filter((item) => item.status === "waiting" || (item.status === "failed" && !item.refused)),
      ...[...files].filter((file) => !isListed(file)).map((file) => {
        const problem = refusal(file);

        nextId += 1;

        return { id: nextId, file, status: problem ? "failed" : "waiting", error: problem, refused: Boolean(problem) };
      }),
    ]);

    // So the same file can be chosen again
    inputRef.current.value = "";
  }

  const update = (id, changes) =>
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...changes } : item)));

  async function upload(queue) {
    const results = [];

    setBusy(true);

    for (const item of queue) {
      update(item.id, { status: "uploading", error: null });

      try {
        results.push(await onUpload(item.file));
        update(item.id, { status: "done" });
      } catch (err) {
        update(item.id, { status: "failed", error: err.message || "Could not upload this PDF." });
      }
    }

    setBusy(false);

    if (results.length > 0) {
      onFinished?.(results, queue.length - results.length);
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);

    if (!inactive) {
      choose(event.dataTransfer.files);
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
          multiple
          accept=".pdf,application/pdf"
          onChange={(event) => choose(event.target.files)}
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
            {dragging ? "Drop them here" : "Drop lecture PDFs, or click to browse"}
          </span>
          <span className={`block text-foreground-soft ${compact ? "max-sm:hidden" : "mt-1"}`}>{idleHint}</span>
        </span>
      </label>

      <p role="status" className="sr-only">
        {busy
          ? `Uploading, ${doneCount} of ${items.length} done`
          : doneCount > 0
          ? `${plural(doneCount, "PDF")} ready to study`
          : ""}
      </p>

      {items.length > 0 && (
        <ul aria-label="Chosen files" className="open-list mt-4">
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <FileRow
                key={item.id}
                item={item}
                busy={inactive}
                onRemove={() => setItems((current) => current.filter((other) => other.id !== item.id))}
                onRetry={() => upload([item])}
              />
            ))}
          </AnimatePresence>
        </ul>
      )}

      {(children || waiting.length > 0 || busy) && (
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
          {children}

          <TactileButton
            icon={UploadCloud}
            onClick={() => upload(waiting)}
            loading={busy}
            disabled={waiting.length === 0 || disabled}
            className="sm:ml-auto"
          >
            {busy ? "Uploading..." : waiting.length > 1 ? `Upload ${waiting.length} PDFs` : "Upload PDF"}
          </TactileButton>
        </div>
      )}
    </div>
  );
}

export default PdfDropzone;
