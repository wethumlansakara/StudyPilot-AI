import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bookmark, ChevronDown, Search, Trash2 } from "lucide-react";

import { deleteSavedQuestion, getSavedQuestions } from "../api/api";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import EmptyState from "../components/EmptyState";
import MarkdownContent from "../components/MarkdownContent";

const SOURCE_LABELS = {
  ai_chat: "AI Chat",
  quiz: "Quiz",
};

// Sentinel filter value for bookmarks that aren't linked to a subject
const NO_SUBJECT = "none";

function SavedQuestions() {
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [subjectFilter, setSubjectFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [removingId, setRemovingId] = useState(null);

  useEffect(() => {
    async function loadSavedQuestions() {
      try {
        setError("");

        const data = await getSavedQuestions();

        setItems(data.saved_questions || []);
      } catch (err) {
        setError(
          err.message ||
            "Could not load saved questions."
        );
      } finally {
        setLoading(false);
      }
    }

    loadSavedQuestions();
  }, []);

  // Only offer subjects that actually have bookmarks
  const subjectOptions = useMemo(() => {
    const map = new Map();

    for (const item of items) {
      if (item.subject_id) {
        map.set(item.subject_id, item.subject_name);
      }
    }

    return [...map.entries()].sort((a, b) =>
      a[1].localeCompare(b[1])
    );
  }, [items]);

  const hasUnlinked = items.some((item) => !item.subject_id);

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();

    return items.filter((item) => {
      if (subjectFilter === NO_SUBJECT && item.subject_id) {
        return false;
      }

      if (
        subjectFilter !== "all" &&
        subjectFilter !== NO_SUBJECT &&
        String(item.subject_id) !== subjectFilter
      ) {
        return false;
      }

      if (!term) {
        return true;
      }

      return [item.question, item.answer, item.subject_name]
        .filter(Boolean)
        .some((text) => text.toLowerCase().includes(term));
    });
  }, [items, subjectFilter, search]);

  function toggleExpanded(itemId) {
    setExpandedIds((current) => {
      const next = new Set(current);

      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }

      return next;
    });
  }

  async function handleRemove(item) {
    const confirmed = window.confirm(
      "Remove this question from Saved Questions?"
    );

    if (!confirmed) {
      return;
    }

    try {
      setRemovingId(item.id);
      setError("");

      await deleteSavedQuestion(item.id);

      setItems((current) =>
        current.filter((entry) => entry.id !== item.id)
      );
    } catch (err) {
      setError(
        err.message ||
          "Could not remove saved question."
      );
    } finally {
      setRemovingId(null);
    }
  }

  function formatDate(value) {
    if (!value) {
      return "";
    }

    return new Date(value).toLocaleDateString();
  }

  return (
    <div className="min-h-screen bg-page text-foreground">
      <Navbar />

      {/* Main */}
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">

        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
          Saved Questions
        </p>

        <h2 className="mt-2 text-3xl font-bold">
          Your Bookmarked Questions
        </h2>

        <p className="mt-2 text-foreground-soft">
          Questions you saved from AI chats and quiz reviews, ready to revise.
        </p>

        {error && (
          <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
            {error}
          </div>
        )}

        {loading ? (
          <p className="mt-8 text-foreground-soft">
            Loading your saved questions...
          </p>
        ) : items.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon={Bookmark}
              title="No saved questions yet"
              description="Use the Save button on an AI answer or on a quiz question after you submit, and it will appear here."
              actionLabel="Ask StudyPilot AI"
              onAction={() => navigate("/ai-assistant")}
            />
          </div>
        ) : (
          <>

            {/* Filters */}
            <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5 sm:flex-row">

              <div className="relative flex-1">
                <Search
                  size={16}
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground"
                />

                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search questions and answers..."
                  className="w-full rounded-xl border border-border bg-page py-3 pl-10 pr-4 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                />
              </div>

              <select
                value={subjectFilter}
                onChange={(event) => setSubjectFilter(event.target.value)}
                className="rounded-xl border border-border bg-page px-4 py-3 text-sm text-foreground outline-none sm:w-56"
              >
                <option value="all">All subjects</option>

                {subjectOptions.map(([id, name]) => (
                  <option key={id} value={String(id)}>
                    {name}
                  </option>
                ))}

                {hasUnlinked && (
                  <option value={NO_SUBJECT}>No subject</option>
                )}
              </select>

            </div>

            <p className="mt-4 text-sm text-muted-foreground">
              Showing {filteredItems.length} of {items.length} saved question{items.length === 1 ? "" : "s"}
            </p>

            {/* List */}
            {filteredItems.length === 0 ? (
              <div className="mt-4 rounded-xl border border-border bg-surface-muted/50 px-5 py-8 text-center text-sm text-muted-foreground">
                No saved questions match your filters.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {filteredItems.map((item) => {
                  const expanded = expandedIds.has(item.id);

                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-border bg-surface"
                    >

                      <div className="flex items-start gap-3 p-5">

                        <button
                          type="button"
                          onClick={() => toggleExpanded(item.id)}
                          aria-expanded={expanded}
                          className="flex min-w-0 flex-1 items-start gap-3 text-left"
                        >
                          <ChevronDown
                            size={18}
                            className={`mt-0.5 shrink-0 text-muted-foreground transition-transform ${
                              expanded ? "rotate-180" : ""
                            }`}
                          />

                          <div className="min-w-0">
                            <p
                              className={`font-medium text-foreground ${
                                expanded ? "" : "line-clamp-2"
                              }`}
                            >
                              {item.question}
                            </p>

                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                              <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 font-medium text-indigo-500">
                                {SOURCE_LABELS[item.source_type] || item.source_type}
                              </span>

                              <span className="text-muted-foreground">
                                {item.subject_name || "No subject"}
                              </span>

                              <span className="text-muted-foreground">
                                · {formatDate(item.created_at)}
                              </span>
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemove(item)}
                          disabled={removingId === item.id}
                          title="Remove bookmark"
                          aria-label="Remove bookmark"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:cursor-wait disabled:opacity-50"
                        >
                          <Trash2 size={16} />
                        </button>

                      </div>

                      {expanded && (
                        <div className="border-t border-border px-5 pb-5 pt-4">

                          <MarkdownContent content={item.answer} />

                          {item.citations?.length > 0 && (
                            <div className="mt-4 flex flex-wrap gap-2">
                              {item.citations.map((citation, index) => (
                                <span
                                  key={`${item.id}-${index}`}
                                  className="rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs text-muted-foreground"
                                >
                                  {citation.filename} · p.{citation.page}
                                </span>
                              ))}
                            </div>
                          )}

                        </div>
                      )}

                    </article>
                  );
                })}
              </div>
            )}

          </>
        )}

      </main>

      <Footer />
    </div>
  );
}

export default SavedQuestions;
