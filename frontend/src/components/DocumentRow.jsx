import { useRef } from "react";
import { Link } from "react-router-dom";
import { m } from "framer-motion";
import { Eye, Sparkles, Trash2 } from "lucide-react";

import IconButton from "./ui/IconButton";
import PdfIcon from "./ui/PdfIcon";
import TactileButton from "./ui/TactileButton";
import { formatDate, plural, subjectAccent } from "./ui/helpers";

// One lecture PDF in a list. Pass `subjectName` where PDFs from different
// subjects are mixed. `onView` is told where the PDF's icon is on screen, so the
// viewer can pick it up from there.
function DocumentRow({ document, subjectName, onAsk, onView, onDelete, deleting }) {
  const iconRef = useRef(null);
  const view = () => onView(iconRef.current.getBoundingClientRect());
  const accent = document.subject_id ? subjectAccent(document.subject_id) : null;

  return (
    <m.li
      layout="position"
      exit={{ opacity: 0, x: -60, transition: { duration: 0.22 } }}
      className="open-row @container"
    >
      {/* By the row's own width: the list is narrow while a PDF is open beside it */}
      <div className="flex flex-col gap-4 py-4 sm:py-5 @xl:flex-row @xl:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <PdfIcon ref={iconRef} />

          <div className="min-w-0">
            <button
              type="button"
              onClick={view}
              className="line-clamp-2 wrap-anywhere text-left text-lg font-semibold leading-snug underline-offset-4 hover:underline"
            >
              {document.filename}
            </button>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-foreground-soft">
              {subjectName !== undefined &&
                (accent ? (
                  <Link
                    to={`/subjects/${document.subject_id}`}
                    viewTransition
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
          <TactileButton size="sm" icon={Sparkles} onClick={onAsk} className="whitespace-nowrap @max-xl:flex-1 @max-xl:px-2!">
            Study with AI
          </TactileButton>
          <TactileButton size="sm" variant="secondary" icon={Eye} onClick={view} className="whitespace-nowrap @max-xl:flex-1 @max-xl:px-2!">
            View PDF
          </TactileButton>
          <IconButton icon={Trash2} tone="danger" label={`Delete ${document.filename}`} onClick={onDelete} disabled={deleting} />
        </div>
      </div>
    </m.li>
  );
}

export default DocumentRow;
