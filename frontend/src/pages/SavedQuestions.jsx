import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import {
  Bookmark,
  Bot,
  ChevronDown,
  Eye,
  EyeOff,
  GraduationCap,
  Layers,
  Trash2,
} from "lucide-react";

import { deleteSavedQuestion } from "../api/api";
import { updateList, useSavedQuestions } from "../api/queries";
import CitationViewer from "../components/CitationViewer";
import EmptyState from "../components/EmptyState";
import MarkdownContent from "../components/MarkdownContent";
import PageBody from "../components/PageBody";
import PageHeader from "../components/PageHeader";
import Alert from "../components/ui/Alert";
import CopyButton from "../components/ui/CopyButton";
import FilterPill from "../components/ui/FilterPill";
import IconButton from "../components/ui/IconButton";
import SearchField from "../components/ui/SearchField";
import MathText from "../components/ui/MathText";
import Segmented from "../components/ui/Segmented";
import TactileButton from "../components/ui/TactileButton";
import { Loading, SavedSkeleton } from "../components/ui/Skeletons";
import { formatDate, subjectAccent } from "../components/ui/helpers";
import { withoutCitations } from "../lib/citations";
import { confirmAction } from "../lib/confirm";

const SOURCES = {
  ai_chat: { label: "AI chat", icon: Bot },
  quiz: { label: "Quiz", icon: GraduationCap },
};

// Sentinel filter value for bookmarks that aren't linked to a subject
const NO_SUBJECT = "none";

const NO_ITEMS = [];

function SavedQuestions() {
  const navigate = useNavigate();

  const { data: items = NO_ITEMS, isPending: loading, isLoadingError, error: loadError, refetch } = useSavedQuestions();
  const [error, setError] = useState("");

  const [sourceFilter, setSourceFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [removingId, setRemovingId] = useState(null);

  // Cited page open in the side viewer
  const [viewing, setViewing] = useState(null);
  const closeViewer = useCallback(() => setViewing(null), []);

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

  const sourceOptions = [
    { value: "all", label: "All", count: items.length },
    ...Object.entries(SOURCES).map(([value, { label }]) => ({
      value,
      label,
      count: items.filter((item) => item.source_type === value).length,
    })),
  ];

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();

    return items.filter((item) => {
      if (sourceFilter !== "all" && item.source_type !== sourceFilter) {
        return false;
      }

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
  }, [items, sourceFilter, subjectFilter, search]);

  const allShown = filteredItems.length > 0 && filteredItems.every((item) => expandedIds.has(item.id));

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
    const confirmed = await confirmAction({
      title: "Remove this question?",
      text: "It leaves your saved questions. You can save it again from where you found it.",
      action: "Remove",
    });

    if (!confirmed) {
      return;
    }

    try {
      setRemovingId(item.id);
      setError("");

      await deleteSavedQuestion(item.id);

      updateList("saved_questions", (current) => current.filter((entry) => entry.id !== item.id));
    } catch (err) {
      setError(
        err.message ||
          "Could not remove saved question."
      );
    } finally {
      setRemovingId(null);
    }
  }

  function resetFilters() {
    setSourceFilter("all");
    setSubjectFilter("all");
    setSearch("");
  }

  function renderItem(item) {
    const expanded = expandedIds.has(item.id);
    const source = SOURCES[item.source_type] || SOURCES.ai_chat;
    const SourceIcon = source.icon;

    return (
      <m.li
        key={item.id}
        layout="position"
        exit={{ opacity: 0, x: -60, transition: { duration: 0.22 } }}
        className="open-row"
      >
        <div className="flex items-start gap-1">
          <button
            type="button"
            onClick={() => toggleExpanded(item.id)}
            aria-expanded={expanded}
            className="group flex min-w-0 flex-1 items-start gap-4 rounded-xl py-5 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className={`block break-words font-display text-lg font-bold leading-snug sm:text-xl ${expanded ? "" : "line-clamp-2"}`}>
                <MathText>{item.question}</MathText>
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-foreground-soft">
                <span className="flex items-center gap-1.5">
                  <SourceIcon size={16} className="text-muted-foreground" />
                  {source.label}
                </span>
                {item.subject_id && (
                  <span className="flex min-w-0 items-center gap-2">
                    <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${subjectAccent(item.subject_id).dot}`} />
                    <span className="truncate">{item.subject_name}</span>
                  </span>
                )}
                <span className="text-muted-foreground">{formatDate(item.created_at)}</span>
              </span>
            </span>

            <m.span
              animate={{ rotate: expanded ? 180 : 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 24 }}
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors group-hover:bg-foreground/7 group-hover:text-foreground"
            >
              <ChevronDown size={21} />
            </m.span>
          </button>

          <IconButton
            icon={Trash2}
            tone="danger"
            label="Remove from saved"
            onClick={() => handleRemove(item)}
            disabled={removingId === item.id}
            className="mt-5"
          />
        </div>

        <AnimatePresence initial={false}>
          {expanded && (
            <m.div
              key="answer"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 34 }}
              className="overflow-hidden"
            >
              <div className="pb-5 pt-1">
                <MarkdownContent
                  content={item.citations?.length > 0 ? item.answer : withoutCitations(item.answer)}
                  sources={item.citations}
                  onCite={setViewing}
                  className="max-w-[72ch]"
                />

                {item.citations?.length > 0 && (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {item.citations.map((citation, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => setViewing(citation)}
                        disabled={!citation.document_id}
                        className="inline-flex h-11 max-w-full items-center gap-2 rounded-full bg-marker px-3.5 text-sm font-semibold text-ink transition hover:shadow-[0_0_0_4px_rgb(255_221_74/0.35)] disabled:pointer-events-none"
                      >
                        <span className="shrink-0 tabular-nums">{index + 1}</span>
                        <span className="truncate">{citation.filename}</span>
                        <span className="shrink-0 font-normal">page {citation.page}</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="-ml-3 mt-2">
                  <CopyButton text={`${item.question}\n\n${withoutCitations(item.answer)}`} />
                </div>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </m.li>
    );
  }

  return (
    <div>
      <PageHeader
        width="max-w-5xl"
        title="Saved questions"
        description="Everything you kept to come back to."
        actions={
          filteredItems.length > 0 && (
            <TactileButton
              icon={Layers}
              onClick={() =>
                navigate("/saved-questions/test", {
                  viewTransition: true,
                  state: { ids: filteredItems.map((item) => item.id) },
                })
              }
            >
              {filteredItems.length === items.length ? "Test me" : `Test me on these ${filteredItems.length}`}
            </TactileButton>
          )
        }
      />

      <PageBody width="max-w-5xl">
        {error && <Alert className="mb-6">{error}</Alert>}

        {loading ? (
          <Loading label="Loading your saved questions">
            <SavedSkeleton />
          </Loading>
        ) : isLoadingError ? (
          <Alert onRetry={refetch}>{loadError.message || "Could not load saved questions."}</Alert>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="No saved questions yet"
            description="Use Save on an AI answer, or on a quiz question after you submit, and it will appear here."
            actionLabel="Ask the AI tutor"
            onAction={() => navigate("/ai-assistant", { viewTransition: true })}
          />
        ) : (
          <>
            <div className="space-y-4">
              <div className="flex flex-col gap-3 md:flex-row">
                <SearchField value={search} onChange={setSearch} label="Search questions and answers" className="flex-1" />
                <Segmented label="Where it was saved" options={sourceOptions} value={sourceFilter} onChange={setSourceFilter} className="shrink-0" />
              </div>

              {subjectOptions.length + (hasUnlinked ? 1 : 0) > 1 && (
                <div role="group" aria-label="Filter by subject" className="chip-row">
                  <FilterPill
                    layoutId="saved-subject-pill"
                    active={subjectFilter === "all"}
                    onClick={() => setSubjectFilter("all")}
                  >
                    All subjects
                  </FilterPill>

                  {subjectOptions.map(([id, name]) => (
                    <FilterPill
                      key={id}
                      layoutId="saved-subject-pill"
                      dot={subjectAccent(id).dot}
                      active={subjectFilter === String(id)}
                      onClick={() => setSubjectFilter(String(id))}
                    >
                      {name}
                    </FilterPill>
                  ))}

                  {hasUnlinked && (
                    <FilterPill
                      layoutId="saved-subject-pill"
                      active={subjectFilter === NO_SUBJECT}
                      onClick={() => setSubjectFilter(NO_SUBJECT)}
                    >
                      No subject
                    </FilterPill>
                  )}
                </div>
              )}
            </div>

            {filteredItems.length === 0 ? (
              <div className="py-12 text-center text-lg text-foreground-soft">
                No saved questions match.
                <button type="button" onClick={resetFilters} className="ml-3 font-semibold text-brand-500 underline underline-offset-4">
                  Clear filters
                </button>
              </div>
            ) : (
              <>
                <div className="mb-3 mt-6 flex items-center justify-between gap-4">
                  <p className="text-foreground-soft" aria-live="polite">
                    {filteredItems.length === items.length
                      ? `${items.length} question${items.length === 1 ? "" : "s"}`
                      : `${filteredItems.length} of ${items.length} questions`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setExpandedIds(allShown ? new Set() : new Set(filteredItems.map((item) => item.id)))}
                    className="flex h-11 items-center gap-2 rounded-full px-3.5 font-semibold text-foreground-soft transition-colors hover:bg-foreground/7 hover:text-foreground"
                  >
                    {allShown ? <EyeOff size={17} /> : <Eye size={17} />}
                    {allShown ? "Hide answers" : "Show all answers"}
                  </button>
                </div>

                <ul className="open-list">
                  <AnimatePresence initial={false}>{filteredItems.map(renderItem)}</AnimatePresence>
                </ul>
              </>
            )}
          </>
        )}
      </PageBody>

      <AnimatePresence>
        {viewing && <CitationViewer key="saved-viewer" citation={viewing} onClose={closeViewer} />}
      </AnimatePresence>
    </div>
  );
}

export default SavedQuestions;
