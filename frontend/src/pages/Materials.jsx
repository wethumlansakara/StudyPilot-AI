import { useCallback, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { FileText } from "lucide-react";

import {
  deleteDocument,
  moveDocument,
  uploadPdf,
} from "../api/api";
import { refreshStudyData, updateList } from "../api/queries";
import CitationViewer from "../components/CitationViewer";
import DocumentRow from "../components/DocumentRow";
import EmptyState from "../components/EmptyState";
import PageBody from "../components/PageBody";
import PageHeader from "../components/PageHeader";
import Alert from "../components/ui/Alert";
import FilterPill from "../components/ui/FilterPill";
import PdfDropzone from "../components/ui/PdfDropzone";
import SearchField from "../components/ui/SearchField";
import Segmented from "../components/ui/Segmented";
import Select from "../components/ui/Select";
import { Loading, RowsSkeleton } from "../components/ui/Skeletons";
import { plural, subjectAccent } from "../components/ui/helpers";
import { confirmAction } from "../lib/confirm";

// Filter value for PDFs that aren't in any subject
const NO_SUBJECT = "none";

const SORTS = [
  { value: "recent", label: "Newest" },
  { value: "name", label: "A to Z" },
  { value: "pages", label: "Longest" },
];

const COMPARE = {
  recent: (a, b) => new Date(b.created_at) - new Date(a.created_at),
  name: (a, b) => a.filename.localeCompare(b.filename, undefined, { numeric: true }),
  pages: (a, b) => (b.total_pages || 0) - (a.total_pages || 0),
};

function Materials() {
  const navigate = useNavigate();

  const { documents, subjects, loading, error: loadError } = useOutletContext();

  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent");

  const [uploadSubjectId, setUploadSubjectId] = useState("");
  const [uploading, setUploading] = useState(false);

  const [deletingId, setDeletingId] = useState(null);
  const [movingId, setMovingId] = useState(null);

  // PDF open in the side viewer, shaped like an AI citation
  const [viewing, setViewing] = useState(null);

  const [actionError, setError] = useState("");
  const error = actionError || loadError?.message;

  const closeViewer = useCallback(() => {
    setViewing(null);
  }, []);

  const subjectNameById = useMemo(
    () => Object.fromEntries(subjects.map((subject) => [subject.id, subject.name])),
    [subjects]
  );

  // Subjects that actually hold PDFs, with counts, for the pills
  const subjectPills = useMemo(() => {
    const counts = new Map();

    for (const doc of documents) {
      if (doc.subject_id) {
        counts.set(doc.subject_id, (counts.get(doc.subject_id) || 0) + 1);
      }
    }

    return subjects
      .filter((subject) => counts.has(subject.id))
      .map((subject) => ({ id: subject.id, name: subject.name, count: counts.get(subject.id) }));
  }, [documents, subjects]);

  const uncategorizedCount = documents.filter((doc) => !doc.subject_id).length;

  const visibleDocuments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return documents
      .filter(
        (doc) =>
          subjectFilter === "all" ||
          (subjectFilter === NO_SUBJECT ? !doc.subject_id : String(doc.subject_id) === subjectFilter)
      )
      .filter((doc) => !query || doc.filename.toLowerCase().includes(query))
      .sort(COMPARE[sortBy]);
  }, [documents, subjectFilter, search, sortBy]);

  // Called by the dropzone, which shows what went wrong itself
  async function handleUpload(file) {
    try {
      setUploading(true);

      const result = await uploadPdf(file, uploadSubjectId || null);

      refreshStudyData();

      return result;
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(doc) {
    const confirmed = await confirmAction({
      title: "Delete this PDF?",
      text: `"${doc.filename}" will be removed, and the AI tutor can no longer read it.`,
      action: "Delete PDF",
    });

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(doc.id);
      setError("");

      await deleteDocument(doc.id);

      if (viewing?.document_id === doc.id) {
        setViewing(null);
      }

      await refreshStudyData();
    } catch (err) {
      setError(err.message || "Could not delete document.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleMove(doc, subjectId) {
    const put = (id) =>
      updateList("documents", (current) => current.map((item) => (item.id === doc.id ? { ...item, subject_id: id } : item)));

    try {
      setMovingId(doc.id);
      setError("");
      put(subjectId);

      await moveDocument(doc.id, subjectId);

      refreshStudyData();
    } catch (err) {
      put(doc.subject_id);
      setError(err.message || "Could not move this PDF.");
    } finally {
      setMovingId(null);
    }
  }

  function resetFilters() {
    setSearch("");
    setSubjectFilter("all");
  }

  return (
    <div>
      <PageHeader
        title="Materials"
        description="Every lecture PDF you've uploaded, across every subject."
      />

      <PageBody>
        {error && (
          <Alert onRetry={loadError && !actionError ? refreshStudyData : undefined} className="mb-6">
            {error}
          </Alert>
        )}

        <PdfDropzone compact onUpload={handleUpload} idleHint="Text is extracted and indexed, so the AI can cite the page.">
          <Select
            aria-label="Subject for this upload"
            value={uploadSubjectId}
            onChange={(event) => setUploadSubjectId(event.target.value)}
            disabled={uploading}
            className="sm:w-80"
          >
            <option value="">No subject yet</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                Add to {subject.name}
              </option>
            ))}
          </Select>
        </PdfDropzone>

        {documents.length > 0 && (
          <div className="mt-10 space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <SearchField value={search} onChange={setSearch} label="Search PDFs by name" className="flex-1" />
              <Segmented label="Sort PDFs" options={SORTS} value={sortBy} onChange={setSortBy} className="shrink-0" />
            </div>

            <div role="group" aria-label="Filter by subject" className="chip-row">
              <FilterPill
                layoutId="materials-subject-pill"
                active={subjectFilter === "all"}
                onClick={() => setSubjectFilter("all")}
                count={documents.length}
              >
                All
              </FilterPill>

              {subjectPills.map((subject) => (
                <FilterPill
                  key={subject.id}
                  layoutId="materials-subject-pill"
                  dot={subjectAccent(subject.id).dot}
                  active={subjectFilter === String(subject.id)}
                  onClick={() => setSubjectFilter(String(subject.id))}
                  count={subject.count}
                >
                  {subject.name}
                </FilterPill>
              ))}

              {uncategorizedCount > 0 && (
                <FilterPill
                  layoutId="materials-subject-pill"
                  active={subjectFilter === NO_SUBJECT}
                  onClick={() => setSubjectFilter(NO_SUBJECT)}
                  count={uncategorizedCount}
                >
                  No subject
                </FilterPill>
              )}
            </div>
          </div>
        )}

        <div className="mt-5">
          {loading ? (
            <Loading label="Loading your PDFs">
              <RowsSkeleton lead="h-16 w-13" buttons={2} />
            </Loading>
          ) : loadError ? null : documents.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="Your library is empty"
              description="Drop your first lecture PDFs above and start learning from it."
            />
          ) : visibleDocuments.length === 0 ? (
            <div className="py-12 text-center text-lg text-foreground-soft">
              No PDFs match.
              <button type="button" onClick={resetFilters} className="ml-3 font-semibold text-brand-500 underline underline-offset-4">
                Clear filters
              </button>
            </div>
          ) : (
            <>
              <p className="sr-only" aria-live="polite">{plural(visibleDocuments.length, "PDF")} shown</p>
              <ul className="open-list">
                <AnimatePresence initial={false}>
                  {visibleDocuments.map((doc) => (
                    <DocumentRow
                      key={doc.id}
                      document={doc}
                      subjectName={subjectNameById[doc.subject_id] || null}
                      subjects={subjects}
                      onMove={(subjectId) => handleMove(doc, subjectId)}
                      moving={movingId === doc.id}
                      onAsk={() => navigate(`/ai-assistant?document=${doc.id}`, { viewTransition: true })}
                      onView={(from) => setViewing({ document_id: doc.id, filename: doc.filename, page: 1, snippet: null, from })}
                      onDelete={() => handleDelete(doc)}
                      deleting={deletingId === doc.id}
                    />
                  ))}
                </AnimatePresence>
              </ul>
            </>
          )}
        </div>
      </PageBody>

      <AnimatePresence>
        {viewing && (
          <CitationViewer
            key="pdf-viewer"
            citation={viewing}
            onClose={closeViewer}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default Materials;
