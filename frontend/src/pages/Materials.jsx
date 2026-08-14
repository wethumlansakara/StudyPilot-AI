import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, FileText, Search, Upload } from "lucide-react";

import {
  deleteDocument,
  getDocuments,
  getSubjects,
  uploadPdf,
} from "../api/api";
import Navbar from "../components/Navbar";
import EmptyState from "../components/EmptyState";

function Materials() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [documents, setDocuments] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent");

  const [uploadSubjectId, setUploadSubjectId] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadMaterials() {
    try {
      setError("");

      const [documentsData, subjectsData] = await Promise.all([
        getDocuments(),
        getSubjects(),
      ]);

      setDocuments(documentsData.documents || []);
      setSubjects(subjectsData.subjects || []);
    } catch (err) {
      setError(
        err.message || "Could not load study materials."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMaterials();
  }, []);

  const subjectNameById = useMemo(() => {
    const map = {};

    for (const subject of subjects) {
      map[subject.id] = subject.name;
    }

    return map;
  }, [subjects]);

  const visibleDocuments = useMemo(() => {
    let result = [...documents];

    if (subjectFilter !== "all") {
      result = result.filter(
        (doc) => String(doc.subject_id) === subjectFilter
      );
    }

    if (search.trim()) {
      const query = search.trim().toLowerCase();

      result = result.filter((doc) =>
        doc.filename.toLowerCase().includes(query)
      );
    }

    if (sortBy === "name") {
      result.sort((a, b) => a.filename.localeCompare(b.filename));
    } else {
      result.sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      );
    }

    return result;
  }, [documents, subjectFilter, search, sortBy]);

  async function handleUpload() {
    if (!selectedFile) {
      setError("Please choose a PDF first.");
      return;
    }

    try {
      setUploading(true);
      setError("");
      setSuccess("");

      const result = await uploadPdf(
        selectedFile,
        uploadSubjectId || null
      );

      setSuccess(`${result.filename} uploaded successfully.`);
      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      await loadMaterials();
    } catch (err) {
      setError(err.message || "Could not upload PDF.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(documentId, filename) {
    const confirmed = window.confirm(`Delete "${filename}"?`);

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(documentId);
      setError("");
      setSuccess("");

      await deleteDocument(documentId);

      setDocuments((current) =>
        current.filter((doc) => doc.id !== documentId)
      );

      setSuccess(`${filename} deleted successfully.`);
    } catch (err) {
      setError(err.message || "Could not delete document.");
    } finally {
      setDeletingId(null);
    }
  }

  function formatDate(value) {
    if (!value) return "";
    return new Date(value).toLocaleDateString();
  }

  return (
    <div className="min-h-screen bg-page text-foreground">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">

        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
          Study Materials
        </p>

        <h2 className="mt-2 text-3xl font-bold">
          Your uploaded PDFs
        </h2>

        <p className="mt-2 text-foreground-soft">
          Every lecture PDF you've uploaded, across every subject.
        </p>

        {error && (
          <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {success && (
          <div className="mt-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400">
            {success}
          </div>
        )}

        {/* Upload */}
        <div className="mt-8 rounded-2xl border border-border bg-surface p-6">

          <h3 className="text-lg font-semibold">
            Upload a material
          </h3>

          <p className="mt-1 text-sm text-muted-foreground">
            A subject is optional — you can organize materials later.
          </p>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row">

            <select
              value={uploadSubjectId}
              onChange={(event) =>
                setUploadSubjectId(event.target.value)
              }
              disabled={uploading}
              className="rounded-xl border border-border bg-page px-4 py-3 text-sm text-foreground outline-none disabled:opacity-50 sm:w-64"
            >
              <option value="">
                No subject (uncategorized)
              </option>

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
              onClick={handleUpload}
              disabled={uploading || !selectedFile}
              className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload size={16} />
              {uploading ? "Uploading..." : "Upload"}
            </button>

          </div>
        </div>

        {/* Filters */}
        {documents.length > 0 && (
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">

            <div className="relative flex-1">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search materials..."
                className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-4 text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
            </div>

            <select
              value={subjectFilter}
              onChange={(event) => setSubjectFilter(event.target.value)}
              className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm text-foreground outline-none"
            >
              <option value="all">All subjects</option>
              {subjects.map((subject) => (
                <option key={subject.id} value={String(subject.id)}>
                  {subject.name}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm text-foreground outline-none"
            >
              <option value="recent">Most recent</option>
              <option value="name">Name (A-Z)</option>
            </select>

          </div>
        )}

        {/* Materials list */}
        <div className="mt-6">

          {loading ? (
            <p className="text-foreground-soft">Loading materials...</p>
          ) : documents.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="Your study space is empty"
              description="Upload your first lecture PDF and start learning with StudyPilot AI."
              actionLabel="Go to Subjects"
              onAction={() => navigate("/subjects")}
            />
          ) : visibleDocuments.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface px-6 py-12 text-center text-foreground-soft">
              No materials match your search.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibleDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-2xl border border-border bg-surface p-5"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-500">
                      <FileText size={20} />
                    </div>

                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {doc.filename}
                      </p>

                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {subjectNameById[doc.subject_id] || "No subject"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    {doc.total_pages !== undefined && (
                      <span>{doc.total_pages} pages</span>
                    )}
                    {doc.total_chunks !== undefined && (
                      <span>{doc.total_chunks} chunks</span>
                    )}
                    <span>{formatDate(doc.created_at)}</span>
                  </div>

                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/ai-assistant?document=${doc.id}`)
                      }
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
                    >
                      <Bot size={14} />
                      Ask AI
                    </button>

                    {doc.subject_id && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/subjects/${doc.subject_id}`)
                        }
                        className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground-soft transition hover:bg-hover hover:text-foreground"
                      >
                        Open
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDelete(doc.id, doc.filename)}
                      disabled={deletingId === doc.id}
                      className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                    >
                      {deletingId === doc.id ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

        </div>

      </main>
    </div>
  );
}

export default Materials;
