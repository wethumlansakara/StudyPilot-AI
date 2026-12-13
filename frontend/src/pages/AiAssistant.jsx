import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Bot, FileText, Upload } from "lucide-react";

import { getDocuments, getSubjects, uploadPdf } from "../api/api";
import Navbar from "../components/Navbar";
import EmptyState from "../components/EmptyState";
import AiChatPanel from "../components/AiChatPanel";

function AiAssistant() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef(null);

  const [documents, setDocuments] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [scope, setScope] = useState(null);
  // scope shape: { type: "document" | "subject" | "all", id, label }

  const [uploadSubjectId, setUploadSubjectId] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [showUpload, setShowUpload] = useState(false);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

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
            setScope({
              type: "document",
              id: match.id,
              label: match.filename,
            });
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

  const subjectNameById = useMemo(() => {
    const map = {};

    for (const subject of subjects) {
      map[subject.id] = subject.name;
    }

    return map;
  }, [subjects]);

  const groupedDocuments = useMemo(() => {
    const groups = {};

    for (const doc of documents) {
      const key = doc.subject_id
        ? subjectNameById[doc.subject_id] || "Other"
        : "Uncategorized";

      if (!groups[key]) {
        groups[key] = [];
      }

      groups[key].push(doc);
    }

    return groups;
  }, [documents, subjectNameById]);

  function handleScopeChange(event) {
    const value = event.target.value;

    setReadyMessage("");

    if (value === "all") {
      setScope({ type: "all", id: null, label: "All Materials" });
      return;
    }

    const doc = documents.find((item) => String(item.id) === value);

    if (doc) {
      setScope({ type: "document", id: doc.id, label: doc.filename });
    } else {
      setScope(null);
    }

    // Clear the ?document= param once the user has taken over
    // scope selection manually.
    if (searchParams.get("document")) {
      setSearchParams({}, { replace: true });
    }
  }

  async function handleUpload() {
    if (!selectedFile) {
      setError("Please choose a PDF first.");
      return;
    }

    try {
      setUploading(true);
      setError("");
      setReadyMessage("");

      const result = await uploadPdf(
        selectedFile,
        uploadSubjectId || null
      );

      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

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
    } catch (err) {
      setError(
        err.message || "We couldn't process this PDF."
      );
    } finally {
      setUploading(false);
    }
  }

  const hasDocuments = documents.length > 0;

  // Bookmarks from a single-document chat are filed under that
  // document's subject; "All Materials" chats have no subject.
  const scopeSubjectId =
    scope?.type === "document"
      ? documents.find((doc) => doc.id === scope.id)?.subject_id ?? null
      : null;

  return (
    <div className="min-h-screen bg-page text-foreground">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">

        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
          AI Assistant
        </p>

        <h2 className="mt-2 text-3xl font-bold">
          Ask StudyPilot AI
        </h2>

        <p className="mt-2 text-foreground-soft">
          Ask questions grounded in your own uploaded materials.
        </p>

        {error && (
          <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {loading ? (
          <p className="mt-8 text-foreground-soft">
            Loading your study materials...
          </p>
        ) : !hasDocuments ? (

          <div className="mt-8 space-y-6">

            <EmptyState
              icon={Bot}
              title="Your AI Study Assistant"
              description="Upload a PDF to start asking questions about your study material."
            />

            <UploadWidget
              subjects={subjects}
              uploadSubjectId={uploadSubjectId}
              setUploadSubjectId={setUploadSubjectId}
              selectedFile={selectedFile}
              setSelectedFile={setSelectedFile}
              uploading={uploading}
              onUpload={handleUpload}
              fileInputRef={fileInputRef}
            />

            <button
              type="button"
              onClick={() => navigate("/subjects")}
              className="w-full rounded-xl border border-border px-5 py-3 text-sm font-semibold text-foreground-soft transition hover:bg-hover hover:text-foreground"
            >
              Choose Existing Material
            </button>

          </div>

        ) : (

          <div className="mt-8 space-y-4">

            {/* Scope selector */}
            <div className="rounded-2xl border border-border bg-surface p-5">

              <label className="mb-2 block text-sm font-medium text-foreground-soft">
                Ask about:
              </label>

              <div className="flex flex-col gap-3 sm:flex-row">

                <select
                  value={
                    scope?.type === "all"
                      ? "all"
                      : scope?.type === "document"
                      ? String(scope.id)
                      : ""
                  }
                  onChange={handleScopeChange}
                  className="flex-1 rounded-xl border border-border bg-page px-4 py-3 text-sm text-foreground outline-none"
                >
                  <option value="" disabled>
                    Choose a document...
                  </option>

                  <option value="all">
                    All Materials
                  </option>

                  {Object.entries(groupedDocuments).map(
                    ([groupLabel, docs]) => (
                      <optgroup key={groupLabel} label={groupLabel}>
                        {docs.map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.filename}
                          </option>
                        ))}
                      </optgroup>
                    )
                  )}
                </select>

                <button
                  type="button"
                  onClick={() => setShowUpload((current) => !current)}
                  className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-semibold text-foreground-soft transition hover:bg-hover hover:text-foreground"
                >
                  <Upload size={16} />
                  Upload PDF
                </button>

              </div>

              {showUpload && (
                <div className="mt-4">
                  <UploadWidget
                    subjects={subjects}
                    uploadSubjectId={uploadSubjectId}
                    setUploadSubjectId={setUploadSubjectId}
                    selectedFile={selectedFile}
                    setSelectedFile={setSelectedFile}
                    uploading={uploading}
                    onUpload={handleUpload}
                    fileInputRef={fileInputRef}
                  />
                </div>
              )}

            </div>

            {readyMessage && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-500">
                {readyMessage}
              </div>
            )}

            {/* Chat */}
            {scope ? (
              <AiChatPanel
                scopeType={scope.type}
                scopeId={scope.id}
                contextLabel={scope.label}
                hasMaterial={true}
                subjectId={scopeSubjectId}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-border bg-surface/50 px-6 py-14 text-center text-foreground-soft">
                Choose a document or "All Materials" above to start chatting.
              </div>
            )}

          </div>
        )}

      </main>
    </div>
  );
}

function UploadWidget({
  subjects,
  uploadSubjectId,
  setUploadSubjectId,
  selectedFile,
  setSelectedFile,
  uploading,
  onUpload,
  fileInputRef,
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-5">

      <p className="text-sm font-medium text-foreground-soft">
        Upload a study material to ask questions about it.
      </p>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row">

        <select
          value={uploadSubjectId}
          onChange={(event) => setUploadSubjectId(event.target.value)}
          disabled={uploading}
          className="rounded-xl border border-border bg-page px-4 py-3 text-sm text-foreground outline-none disabled:opacity-50 sm:w-56"
        >
          <option value="">No subject (uncategorized)</option>
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
            </option>
          ))}
        </select>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          onChange={(event) =>
            setSelectedFile(event.target.files?.[0] || null)
          }
          disabled={uploading}
          className="flex-1 rounded-xl border border-border bg-page px-3 py-2.5 text-sm text-foreground-soft file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white disabled:opacity-50"
        />

        <button
          type="button"
          onClick={onUpload}
          disabled={uploading || !selectedFile}
          className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <FileText size={16} />
          {uploading ? "Uploading..." : "Upload"}
        </button>

      </div>

      {uploading && (
        <p className="mt-3 text-xs text-muted-foreground">
          Extracting text and creating embeddings. Please wait...
        </p>
      )}

    </div>
  );
}

export default AiAssistant;
