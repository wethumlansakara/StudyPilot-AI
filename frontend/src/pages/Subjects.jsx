import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import { BookOpen, FileText, Layers, Pencil, Plus, Tag, Target, Trash2, X } from "lucide-react";

import {
  createSubject,
  deleteSubject,
  updateSubject,
} from "../api/api";
import { refreshStudyData } from "../api/queries";
import EmptyState from "../components/EmptyState";
import PageBody from "../components/PageBody";
import PageHeader from "../components/PageHeader";
import Alert from "../components/ui/Alert";
import Dialog from "../components/ui/Dialog";
import IconButton from "../components/ui/IconButton";
import Kbd from "../components/ui/Kbd";
import PathBar from "../components/ui/PathBar";
import SearchField from "../components/ui/SearchField";
import SubjectBadge from "../components/ui/SubjectBadge";
import TactileButton from "../components/ui/TactileButton";
import TextField from "../components/ui/TextField";
import { isTypingTarget, plural, scoreTone, subjectAccent, TONE_TEXT } from "../components/ui/helpers";
import { confirmAction } from "../lib/confirm";

// Create / edit dialog. `subject` is null when creating.
function SubjectModal({ subject, onClose, onSaved }) {
  const editing = Boolean(subject);

  const [name, setName] = useState(subject?.name || "");
  const [description, setDescription] = useState(subject?.description || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();

    const trimmedName = name.trim();

    if (!trimmedName) {
      setError("Please enter a subject name.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const trimmedDescription = description.trim() || null;

      const result = editing
        ? await updateSubject(subject.id, trimmedName, trimmedDescription)
        : await createSubject(trimmedName, trimmedDescription);

      onSaved(result.subject, editing);
    } catch (err) {
      setError(
        err.message ||
          (editing ? "Could not update subject." : "Could not create subject.")
      );
      setSaving(false);
    }
  }

  return (
    <Dialog labelledBy="subject-modal-title" onClose={onClose} busy={saving}>
      <form onSubmit={handleSubmit} className="overflow-y-auto p-6 sm:p-8">
        <IconButton icon={X} label="Close" onClick={onClose} disabled={saving} className="absolute right-4 top-4" />

        <h2 id="subject-modal-title" className="pr-10 text-3xl font-bold">
          {editing ? "Edit subject" : "New subject"}
        </h2>

        <p className="mt-1.5 text-foreground-soft">
          {editing
            ? "Rename this module or update its description."
            : "A subject groups your lecture PDFs, summaries, quizzes and flashcards."}
        </p>

        <div className="mt-6 space-y-4">
          <TextField
            id="subject-name"
            label="Name"
            icon={Tag}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Example: Artificial Intelligence"
            maxLength={120}
            disabled={saving}
            data-autofocus
          />

          <div>
            <label htmlFor="subject-description" className="mb-1.5 block text-sm font-medium text-foreground-soft">
              Description <span className="font-normal text-muted-foreground">(optional)</span>
            </label>

            <textarea
              id="subject-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Module code, lecturer, exam date..."
              rows={3}
              maxLength={500}
              disabled={saving}
              className="w-full resize-none rounded-xl border border-border bg-surface px-4 py-3 text-foreground outline-none transition placeholder:text-muted-foreground focus:border-brand-400 focus:ring-4 focus:ring-brand-400/25 disabled:opacity-60"
            />
          </div>
        </div>

        {error && <Alert className="mt-4">{error}</Alert>}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <TactileButton variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </TactileButton>

          <TactileButton type="submit" icon={editing ? Pencil : Plus} loading={saving}>
            {editing ? "Save changes" : "Create subject"}
          </TactileButton>
        </div>
      </form>
    </Dialog>
  );
}

function SubjectCard({ subject, path, score, counts, deleting, onEdit, onDelete }) {
  return (
    <article
      className={`panel panel-link relative flex h-full flex-col p-5 sm:p-6 ${deleting ? "opacity-50" : ""}`}
      style={{ "--accent": subjectAccent(subject.id).hex }}
    >
      <div className="flex items-start justify-between">
        <SubjectBadge subject={subject} />

        <div className="relative z-10 -mr-2 -mt-1 flex">
          <IconButton icon={Pencil} size={17} label={`Edit ${subject.name}`} onClick={onEdit} />
          <IconButton icon={Trash2} size={17} tone="danger" label={`Delete ${subject.name}`} onClick={onDelete} disabled={deleting} />
        </div>
      </div>

      <h2 className="mt-5 text-xl font-bold leading-snug">
        {/* Stretched link: the whole card opens the subject */}
        <Link
          to={`/subjects/${subject.id}`}
          viewTransition
          className="line-clamp-2 break-words after:absolute after:inset-0 after:rounded-[1.25rem]"
        >
          {subject.name}
        </Link>
      </h2>
      {subject.description && <p className="mt-1 line-clamp-2 text-foreground-soft">{subject.description}</p>}

      <ul className="mb-6 mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[15px] text-foreground-soft">
        {counts.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-1.5">
            <Icon size={16} className="text-muted-foreground" />
            {text}
          </li>
        ))}
      </ul>

      {path && (
        <div className="mt-auto">
          <p className="mb-2.5 flex items-baseline justify-between gap-3 text-[15px]">
            <span className="truncate font-semibold">{path.next ? path.next.nextTitle : "Path complete"}</span>
            {score !== null && (
              <span className={`shrink-0 font-bold tabular-nums ${TONE_TEXT[scoreTone(score)]}`}>{Math.round(score)}% average</span>
            )}
          </p>
          <PathBar path={path} />
        </div>
      )}
    </article>
  );
}

const GRID = "grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3";

function Subjects() {
  const study = useOutletContext();
  const { subjects, documents, quizzes, decks, pathBySubject, progress, loading } = study;

  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [deletingId, setDeletingId] = useState(null);
  const [actionError, setActionError] = useState("");

  // The subject being edited. Creating lives in the URL (?new=1) so
  // any page can open it.
  const [editing, setEditing] = useState(null);
  const modal = editing || (searchParams.has("new") ? "new" : null);
  const error = actionError || study.error?.message;

  const scoreBySubject = useMemo(
    () =>
      Object.fromEntries(
        (progress?.subject_breakdown || [])
          .filter((row) => row.average_score_percent !== null)
          .map((row) => [row.subject_id, Number(row.average_score_percent)])
      ),
    [progress]
  );

  const openNew = () => setSearchParams({ new: "1" }, { replace: true });

  // N starts a new subject
  useEffect(() => {
    function handleKeyDown(event) {
      if (
        event.key.toLowerCase() === "n" &&
        !isTypingTarget(event.target) &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !document.querySelector('[aria-modal="true"]')
      ) {
        event.preventDefault();
        setSearchParams({ new: "1" }, { replace: true });
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setSearchParams]);

  function closeModal() {
    setEditing(null);
    setSearchParams({}, { replace: true });
  }

  function handleSaved() {
    closeModal();
    refreshStudyData();
  }

  async function handleDeleteSubject(subject) {
    const confirmed = await confirmAction({
      title: `Delete "${subject.name}"?`,
      text: "Its PDFs, summaries, quizzes and flashcards will also be removed.",
      action: "Delete subject",
    });

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(subject.id);
      setActionError("");

      await deleteSubject(subject.id);

      await refreshStudyData();
    } catch (err) {
      setActionError(
        err.message || "Could not delete subject."
      );
    } finally {
      setDeletingId(null);
    }
  }

  function countsFor(subject) {
    const count = (items) => items.filter((item) => Number(item.subject_id) === Number(subject.id)).length;
    const quizCount = count(quizzes);

    return [
      { icon: FileText, text: plural(count(documents), "PDF") },
      { icon: Target, text: `${quizCount} ${quizCount === 1 ? "quiz" : "quizzes"}` },
      { icon: Layers, text: plural(count(decks), "deck") },
    ];
  }

  const visibleSubjects = useMemo(() => {
    if (!search.trim()) {
      return subjects;
    }

    const query = search.trim().toLowerCase();

    return subjects.filter((subject) =>
      [subject.name, subject.description]
        .filter(Boolean)
        .some((text) => text.toLowerCase().includes(query))
    );
  }, [subjects, search]);

  return (
    <div>
      <PageHeader
        title="Subjects"
        description="One for each module you're taking."
        actions={
          <TactileButton icon={Plus} onClick={openNew}>
            New subject
          </TactileButton>
        }
      />

      <PageBody>
        {error && <Alert className="mb-6">{error}</Alert>}

        {subjects.length > 0 && (
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SearchField value={search} onChange={setSearch} label="Search subjects" className="sm:w-96" />

            <p className="text-foreground-soft" aria-live="polite">
              {search.trim()
                ? `${visibleSubjects.length} of ${plural(subjects.length, "subject")}`
                : plural(subjects.length, "subject")}
            </p>
          </div>
        )}

        {loading ? (
          <div className={GRID} aria-busy="true">
            {[0, 1, 2].map((index) => (
              <div key={index} className="skeleton h-64 rounded-3xl" />
            ))}
          </div>
        ) : subjects.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No subjects yet"
            description="Create one for each module, then add its lecture PDFs."
            actionLabel="Create a subject"
            onAction={openNew}
          />
        ) : visibleSubjects.length === 0 ? (
          <div className="py-12 text-center text-lg text-foreground-soft">
            No subjects match "{search.trim()}".
            <button type="button" onClick={() => setSearch("")} className="ml-3 font-semibold text-brand-500 underline underline-offset-4">
              Clear search
            </button>
          </div>
        ) : (
          <ul className={GRID}>
            <AnimatePresence initial={false} mode="popLayout">
              {visibleSubjects.map((subject) => (
                <m.li
                  key={subject.id}
                  layout="position"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.18 } }}
                  transition={{ type: "spring", stiffness: 320, damping: 30 }}
                >
                  <SubjectCard
                    subject={subject}
                    path={pathBySubject[subject.id]}
                    score={scoreBySubject[subject.id] ?? null}
                    counts={countsFor(subject)}
                    deleting={deletingId === subject.id}
                    onEdit={() => setEditing(subject)}
                    onDelete={() => handleDeleteSubject(subject)}
                  />
                </m.li>
              ))}
            </AnimatePresence>

            {!search.trim() && (
              <li>
                <button
                  type="button"
                  onClick={openNew}
                  aria-keyshortcuts="n"
                  className="group flex h-full min-h-40 w-full flex-col items-center justify-center gap-3 rounded-[1.25rem] border-2 border-dashed border-border text-lg font-semibold text-foreground-soft transition-colors hover:border-brand-400 hover:bg-surface hover:text-foreground"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-foreground/7 transition-colors group-hover:bg-primary group-hover:text-white">
                    <Plus size={22} />
                  </span>
                  <span className="flex items-center gap-2.5">
                    New subject
                    <Kbd className="hidden lg:inline-flex">N</Kbd>
                  </span>
                </button>
              </li>
            )}
          </ul>
        )}
      </PageBody>

      <AnimatePresence>
        {modal && (
          <SubjectModal
            key={modal === "new" ? "new" : modal.id}
            subject={modal === "new" ? null : modal}
            onClose={closeModal}
            onSaved={handleSaved}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default Subjects;
