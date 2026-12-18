import { Link } from "react-router-dom";
import { m } from "framer-motion";
import { Eye, Sparkles, Trash2 } from "lucide-react";

import IconButton from "./ui/IconButton";
import TactileButton from "./ui/TactileButton";
import { formatDate, plural, subjectAccent } from "./ui/helpers";

// One lecture PDF in a list. Pass `subjectName` where PDFs from different
// subjects are mixed.
function DocumentRow({ document, subjectName, onAsk, onView, onDelete, deleting }) {
  const accent = document.subject_id ? subjectAccent(document.subject_id) : null;

  return (
    <m.li
      layout="position"
      exit={{ opacity: 0, x: -60, transition: { duration: 0.22 } }}
      className="flex flex-col gap-4 p-4 transition-colors hover:bg-hover sm:p-5 md:flex-row md:items-center"
    >
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span
          aria-hidden="true"
          className="flex h-13 w-11 shrink-0 items-end justify-center rounded-lg rounded-tr-2xl bg-rose-600 pb-1.5 text-xs font-extrabold text-white"
        >
          PDF
        </span>

        <div className="min-w-0">
          <button
            type="button"
            onClick={onView}
            className="line-clamp-2 wrap-anywhere text-left text-lg font-semibold leading-snug underline-offset-4 hover:underline"
          >
            {document.filename}
          </button>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-foreground-soft">
            {subjectName !== undefined &&
              (accent ? (
                <Link
                  to={`/subjects/${document.subject_id}`}
                  className="flex min-w-0 items-center gap-2 font-semibold underline-offset-4 hover:text-foreground hover:underline"
                >
                  <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${accent.dot}`} />
                  <span className="truncate">{subjectName || "Subject"}</span>
                </Link>
              ) : (
                <span>No subject</span>
              ))}
            {document.total_pages !== undefined && <span>{plural(document.total_pages, "page")}</span>}
            <span>{formatDate(document.created_at)}</span>
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <TactileButton size="sm" icon={Sparkles} onClick={onAsk} className="whitespace-nowrap max-md:flex-1 max-md:px-2!">
          Study with AI
        </TactileButton>
        <TactileButton size="sm" variant="secondary" icon={Eye} onClick={onView} className="whitespace-nowrap max-md:flex-1 max-md:px-2!">
          View PDF
        </TactileButton>
        <IconButton icon={Trash2} tone="danger" label={`Delete ${document.filename}`} onClick={onDelete} disabled={deleting} />
      </div>
    </m.li>
  );
}

export default DocumentRow;
