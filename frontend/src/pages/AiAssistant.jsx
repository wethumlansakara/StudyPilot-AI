import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import { Bot, FileText, Layers, Search, Upload, X } from "lucide-react";

import { getDocuments, getSubjects, uploadPdf } from "../api/api";
import EmptyState from "../components/EmptyState";
import PageBody from "../components/PageBody";
import PageHeader from "../components/PageHeader";
import AiChatPanel from "../components/AiChatPanel";
import Alert from "../components/ui/Alert";
import Dialog from "../components/ui/Dialog";
import IconButton from "../components/ui/IconButton";
import PdfDropzone from "../components/ui/PdfDropzone";
import Select from "../components/ui/Select";
import { plural } from "../components/ui/helpers";

const EVERYTHING = { type: "all", id: null, label: "All Materials" };

const documentScope = (doc) => ({ type: "document", id: doc.id, label: doc.filename });

// One selectable row in the scope list, with a gliding highlight
function ScopeOption({ active, onClick, icon: Icon, label, detail }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={label}
      className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
        active ? "text-white" : "text-foreground-soft hover:bg-foreground/5 hover:text-foreground"
      }`}
    >
      {active && (
        <m.span
          layoutId="ai-scope-highlight"
          className="absolute inset-0 rounded-xl bg-primary"
          transition={{ type: "spring", stiffness: 420, damping: 36 }}
        />
      )}

      <Icon size={18} className={`relative shrink-0 ${active ? "" : "text-muted-foreground"}`} />

      <span className="relative min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-tight">{label}</span>
        {detail && <span className={`block truncate text-sm ${active ? "text-white" : "text-muted-foreground"}`}>{detail}</span>}
      </span>
    </button>
  );
}

function AiAssistant() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [documents, setDocuments] = useState([]);
  const [subjects, setSubjects] = useState([]);

  // What the tutor may read: { type: "document" | "all", id, label }
  const [scope, setScope] = useState(EVERYTHING);

  const [uploadSubjectId, setUploadSubjectId] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [filter, setFilter] = useState("");

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");
  const [readyMessage, setReadyMessage] = useState("");

  const preselectedDocumentId = searchParams.get("document");

  async function loadData() {
    const [documentsData, subjectsData] = await Promise.all([
      getDocuments(),
      getSubjects(),
    ]);

    setDocuments(documentsData.documents || []);
    setSubjects(subjectsData.subjects || []);

    return documentsData.documents || [];
  }

  useEffect(() => {
    async function init() {
      try {
        setError("");

        const docs = await loadData();

        if (preselectedDocumentId) {
          const match = docs.find(
            (doc) => String(doc.id) === preselectedDocumentId
          );

          if (match) {
            setScope(documentScope(match));
          }
        }
      } catch (err) {
        setError(
          err.message || "Could not load your study materials."
        );
      } finally {
        setLoading(false);
      }
    }

    init();
    // Only run once on mount - the preselected document is a
    // one-time entry point, not something to re-apply on every
    // documents/subjects refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const subjectNameById = useMemo(
    () => Object.fromEntries(subjects.map((subject) => [subject.id, subject.name])),
    [subjects]
  );

  // [subject name, its PDFs], for the list and the phone picker
  const groups = useMemo(() => {
    const bySubject = new Map();

    for (const doc of documents) {
      const key = doc.subject_id ? subjectNameById[doc.subject_id] || "Other" : "No subject";

      bySubject.set(key, [...(bySubject.get(key) || []), doc]);
    }

    return [...bySubject];
  }, [documents, subjectNameById]);

  const term = filter.trim().toLowerCase();
  const visibleGroups = groups
    .map(([name, docs]) => [name, docs.filter((doc) => doc.filename.toLowerCase().includes(term))])
    .filter(([, docs]) => docs.length > 0);

  function chooseScope(nextScope) {
    setReadyMessage("");
    setScope(nextScope);

    // Clear the ?document= param once the user has taken over
    // scope selection manually.
    if (searchParams.get("document")) {
      setSearchParams({}, { replace: true });
    }
  }

  // Called by the dropzone; resolves true when the upload worked
  async function handleUpload(file) {
    try {
      setUploading(true);
      setError("");
      setReadyMessage("");

      const result = await uploadPdf(
        file,
        uploadSubjectId || null
      );

      await loadData();

      setScope({
        type: "document",
        id: result.document_id,
        label: result.filename,
      });

      setReadyMessage(
        `${result.filename} is ready. Ask anything about it.`
      );

      setShowUpload(false);

      return true;
    } catch (err) {
      setError(
        err.message || "We couldn't process this PDF."
      );

      return false;
    } finally {
      setUploading(false);
    }
  }

  const hasDocuments = documents.length > 0;

  // Bookmarks from a single-document chat are filed under that
  // document's subject; "All Materials" chats have no subject.
  const scopeSubjectId =
    scope.type === "document"
      ? documents.find((doc) => doc.id === scope.id)?.subject_id ?? null
      : null;

  const dropzone = (
    <PdfDropzone onUpload={handleUpload}>
      <Select
        aria-label="Subject for this upload"
        value={uploadSubjectId}
        onChange={(event) => setUploadSubjectId(event.target.value)}
        disabled={uploading}
        className="sm:w-64"
      >
        <option value="">No subject yet</option>
        {subjects.map((subject) => (
          <option key={subject.id} value={subject.id}>
            Add to {subject.name}
          </option>
        ))}
      </Select>
    </PdfDropzone>
  );

  return (
    <div>
      <PageHeader
        title="AI tutor"
        width="max-w-7xl"
        description={
          <span className="max-lg:hidden">Answers come only from your own material, with the page they're on.</span>
        }
      />

      <PageBody width="max-w-7xl">
        {error && !showUpload && <Alert className="mb-5">{error}</Alert>}

        {loading ? (
          <div className="ai-tutor-grid grid grid-cols-1 gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]" aria-busy="true">
            <div className="ai-tutor-sidebar skeleton h-96 max-lg:hidden" />
            <div className="skeleton h-[32rem]" />
          </div>
        ) : !hasDocuments ? (
          <div className="mx-auto max-w-3xl space-y-6">
            <EmptyState
              icon={Bot}
              title="Meet your AI tutor"
              description="Upload a lecture PDF and ask anything about it. Every answer cites the exact pages it came from."
              actionLabel="Go to my subjects"
              onAction={() => navigate("/subjects")}
            />

            {dropzone}
          </div>
        ) : (
          <div className="ai-tutor-grid grid grid-cols-1 items-start gap-3 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-5">
            {/* Phones pick what to ask about from a menu */}
            <div className="flex gap-2 lg:hidden">
              <Select
                aria-label="Ask about"
                value={scope.id ?? "all"}
                onChange={(event) => {
                  const doc = documents.find((item) => String(item.id) === event.target.value);

                  chooseScope(doc ? documentScope(doc) : EVERYTHING);
                }}
                className="flex-1"
              >
                <option value="all">All materials</option>
                {groups.map(([name, docs]) => (
                  <optgroup key={name} label={name}>
                    {docs.map((doc) => (
                      <option key={doc.id} value={doc.id}>{doc.filename}</option>
                    ))}
                  </optgroup>
                ))}
              </Select>
              <IconButton
                icon={Upload}
                size={19}
                label="Upload a PDF"
                onClick={() => setShowUpload(true)}
                className="h-12! w-12! rounded-xl! border border-border bg-surface"
              />
            </div>

            <aside className="ai-tutor-sidebar panel flex flex-col p-3 max-lg:hidden lg:sticky lg:top-6 lg:h-[max(30rem,calc(100dvh-11rem))]">
              <div className="flex items-center justify-between pb-2 pl-3">
                <h2 className="text-lg font-bold">Ask about</h2>
                <IconButton icon={Upload} label="Upload a PDF" onClick={() => setShowUpload(true)} />
              </div>

              <ScopeOption
                active={scope.type === "all"}
                onClick={() => chooseScope(EVERYTHING)}
                icon={Layers}
                label="All materials"
                detail={plural(documents.length, "PDF")}
              />

              {documents.length > 5 && (
                <div className="relative mt-3">
                  <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="search"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                    placeholder="Find a PDF"
                    aria-label="Find a PDF"
                    className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-[15px] text-foreground outline-none placeholder:text-muted-foreground focus:border-brand-400 focus:ring-4 focus:ring-brand-400/25"
                  />
                </div>
              )}

              <div className="mt-2 min-h-0 flex-1 space-y-3 overflow-y-auto">
                {visibleGroups.map(([name, docs]) => (
                  <section key={name}>
                    <h3 className="truncate px-3 pb-1 pt-2 font-sans text-sm font-semibold tracking-normal text-muted-foreground">
                      {name}
                    </h3>

                    {docs.map((doc) => (
                      <ScopeOption
                        key={doc.id}
                        active={scope.type === "document" && scope.id === doc.id}
                        onClick={() => chooseScope(documentScope(doc))}
                        icon={FileText}
                        label={doc.filename}
                        detail={doc.total_pages !== undefined ? plural(doc.total_pages, "page") : null}
                      />
                    ))}
                  </section>
                ))}

                {visibleGroups.length === 0 && (
                  <p className="px-3 py-4 text-foreground-soft">No PDFs match "{filter.trim()}".</p>
                )}
              </div>
            </aside>

            <div className="min-w-0">
              {readyMessage && (
                <Alert tone="success" onDismiss={() => setReadyMessage("")} className="mb-4">
                  {readyMessage}
                </Alert>
              )}

              <AiChatPanel
                // A new scope starts a fresh conversation
                key={`${scope.type}-${scope.id}`}
                scopeType={scope.type}
                scopeId={scope.id}
                contextLabel={scope.label}
                hasMaterial={true}
                subjectId={scopeSubjectId}
                className="h-[max(26rem,calc(100dvh-18.5rem))] lg:h-[max(30rem,calc(100dvh-11rem))]"
              />
            </div>
          </div>
        )}
      </PageBody>

      <AnimatePresence>
        {showUpload && (
          <Dialog labelledBy="upload-title" onClose={() => setShowUpload(false)} busy={uploading} className="max-w-xl">
            <div className="overflow-y-auto p-5 sm:p-7">
              <div className="mb-5 flex items-center justify-between">
                <h2 id="upload-title" className="text-2xl font-bold">Upload a PDF</h2>
                <IconButton icon={X} size={20} label="Close" onClick={() => setShowUpload(false)} disabled={uploading} />
              </div>
              {error && <Alert className="mb-4">{error}</Alert>}
              {dropzone}
            </div>
          </Dialog>
        )}
      </AnimatePresence>
    </div>
  );
}

export default AiAssistant;
