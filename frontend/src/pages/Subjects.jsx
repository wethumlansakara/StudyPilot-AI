import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Search } from "lucide-react";

import {
  createSubject,
  deleteSubject,
  getSubjects,
} from "../api/api";
import Navbar from "../components/Navbar";
import EmptyState from "../components/EmptyState";

function Subjects() {
  const navigate = useNavigate();

  const [subjects, setSubjects] = useState([]);
  const [name, setName] = useState("");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState("");

  async function loadSubjects() {
    try {
      setError("");

      const data = await getSubjects();

      setSubjects(data.subjects || []);
    } catch (err) {
      setError(
        err.message || "Could not load subjects."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSubjects();
  }, []);

  async function handleCreateSubject(event) {
    event.preventDefault();

    const trimmedName = name.trim();

    if (!trimmedName) {
      setError("Please enter a subject name.");
      return;
    }

    try {
      setCreating(true);
      setError("");

      await createSubject(trimmedName);

      setName("");

      await loadSubjects();
    } catch (err) {
      setError(
        err.message || "Could not create subject."
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteSubject(subjectId) {
    const confirmed = window.confirm(
      "Delete this subject? Its related study materials may also be removed."
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(subjectId);
      setError("");

      await deleteSubject(subjectId);

      setSubjects((currentSubjects) =>
        currentSubjects.filter(
          (subject) => subject.id !== subjectId
        )
      );
    } catch (err) {
      setError(
        err.message || "Could not delete subject."
      );
    } finally {
      setDeletingId(null);
    }
  }

  const visibleSubjects = useMemo(() => {
    if (!search.trim()) {
      return subjects;
    }

    const query = search.trim().toLowerCase();

    return subjects.filter((subject) =>
      subject.name.toLowerCase().includes(query)
    );
  }, [subjects, search]);

  return (
    <div className="min-h-screen bg-page text-foreground">
      <Navbar />

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">

        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">

          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
              Subjects
            </p>

            <h2 className="mt-2 text-3xl font-bold">
              Your study subjects
            </h2>

            <p className="mt-2 text-foreground-soft">
              Organize your PDFs and AI study sessions by subject.
            </p>
          </div>

          {/* Add Subject Form */}
          <form
            onSubmit={handleCreateSubject}
            className="flex w-full max-w-lg flex-col gap-3 sm:flex-row"
          >

            <input
              type="text"
              value={name}
              onChange={(e) =>
                setName(e.target.value)
              }
              placeholder="Example: Artificial Intelligence"
              disabled={creating}
              className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-4 py-3 text-foreground outline-none transition placeholder:text-muted-foreground focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
            />

            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creating
                ? "Adding..."
                : "+ Add Subject"}
            </button>

          </form>
        </div>

        {/* Error */}
        {error && (
          <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {/* Search */}
        {subjects.length > 0 && (
          <div className="relative mt-8 max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search subjects..."
              className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-4 text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
        )}

        {/* Subjects */}
        <div className="mt-8">

          {loading ? (
            <p className="text-foreground-soft">
              Loading subjects...
            </p>
          ) : subjects.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No subjects yet"
              description="Create your first subject, then you can upload lecture PDFs and start asking StudyPilot AI questions."
            />
          ) : visibleSubjects.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface px-6 py-12 text-center text-foreground-soft">
              No subjects match your search.
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">

              {visibleSubjects.map((subject) => (
                <div
                  key={subject.id}
                  className="group rounded-2xl border border-border bg-surface p-6 transition hover:border-indigo-500/50"
                >

                  <div className="flex items-start justify-between gap-4">

                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600/15 font-bold text-indigo-500">
                      {subject.name
                        ?.charAt(0)
                        .toUpperCase()}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleDeleteSubject(subject.id)
                      }
                      disabled={deletingId === subject.id}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                    >
                      {deletingId === subject.id
                        ? "Deleting..."
                        : "Delete"}
                    </button>

                  </div>

                  <h3 className="mt-5 text-xl font-semibold">
                    {subject.name}
                  </h3>

                  <p className="mt-2 min-h-12 text-sm leading-6 text-foreground-soft">
                    {subject.description ||
                      "Upload your lecture materials and study with AI."}
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
                    {subject.total_documents} materials · {subject.total_chunks} chunks
                  </p>

                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/subjects/${subject.id}`
                      )
                    }
                    className="mt-6 w-full rounded-xl border border-border px-4 py-3 text-sm font-semibold text-foreground-soft transition group-hover:border-indigo-500/40 hover:bg-indigo-600 hover:text-white"
                  >
                    Open Subject
                  </button>

                </div>
              ))}

            </div>
          )}

        </div>

      </main>
    </div>
  );
}

export default Subjects;
