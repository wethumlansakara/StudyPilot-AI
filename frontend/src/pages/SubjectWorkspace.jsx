import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useOutletContext, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import {
  Bot,
  BookOpenText,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  GraduationCap,
  Layers,
  Minus,
  Play,
  Plus,
  Route,
  ScrollText,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import {
  deleteDocument,
  deleteFlashcardDeck,
  deleteQuiz,
  deleteSummary,
  generateFlashcards,
  generateQuiz,
  generateSummary,
  startExam,
  uploadPdf,
} from "../api/api";
import { refreshStudyData, updateList } from "../api/queries";
import AiChatPanel from "../components/AiChatPanel";
import BarRows from "../components/charts/BarRows";
import CitationViewer from "../components/CitationViewer";
import DocumentRow from "../components/DocumentRow";
import EmptyState from "../components/EmptyState";
import LearningPath from "../components/LearningPath";
import MarkdownContent from "../components/MarkdownContent";
import NextStep from "../components/NextStep";
import PageBody from "../components/PageBody";
import PageHeader from "../components/PageHeader";
import SharedTitle from "../components/SharedTitle";
import WritingScene from "../components/WritingScene";
import Alert from "../components/ui/Alert";
import CopyButton from "../components/ui/CopyButton";
import Dialog from "../components/ui/Dialog";
import IconButton from "../components/ui/IconButton";
import Meter from "../components/ui/Meter";
import PathBar from "../components/ui/PathBar";
import PdfDropzone from "../components/ui/PdfDropzone";
import ScoreRing from "../components/ui/ScoreRing";
import Segmented from "../components/ui/Segmented";
import Select from "../components/ui/Select";
import { Loading, WorkspaceSkeleton } from "../components/ui/Skeletons";
import SubjectBadge from "../components/ui/SubjectBadge";
import TabStrip from "../components/ui/TabStrip";
import TactileButton from "../components/ui/TactileButton";
import { formatDate, formatUpcoming, plural, scoreTone, subjectStyle, TONE_BAR } from "../components/ui/helpers";
import { confirmAction } from "../lib/confirm";
import { useIsWriting, useStartJob } from "../lib/jobs";
import { buildStudyPath } from "../lib/studyPath";
import { clearQuizDraft } from "../lib/quizDraft";

const TABS = [
  { id: "path", label: "Path", icon: Route },
  { id: "documents", label: "Lectures", icon: FileText },
  { id: "tutor", label: "AI tutor", icon: Bot },
  { id: "summaries", label: "Summaries", icon: ScrollText },
  { id: "quizzes", label: "Quiz and exam", icon: GraduationCap },
  { id: "flashcards", label: "Flashcards", icon: Layers },
];

const SUMMARY_LENGTHS = [
  { value: "short", label: "Short" },
  { value: "detailed", label: "Detailed" },
];

// In minutes. Two minutes a question suits most exams.
const EXAM_TIMES = [
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 45, label: "45 min" },
  { value: null, label: "No limit" },
];

const PANEL_SPRING = { type: "spring", stiffness: 300, damping: 32 };

// Enter/exit used by every list in the workspace
const ROW_MOTION = {
  layout: "position",
  initial: { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, x: -60, transition: { duration: 0.22 } },
  transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
};

const ROW_CLASS =
  "open-row flex flex-col gap-4 py-5 md:flex-row md:items-center md:gap-8";

const LIST_CLASS = "open-list mt-8";

// Markdown → plain text, without its headings, tables and code
function previewText(markdown) {
  return (markdown || "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/^\s*(#|\|).*$/gm, "")
    .replace(/^\s*[-*>]\s+/gm, "")
    .replace(/\*\*|[_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function readingMinutes(markdown) {
  return Math.max(1, Math.round(previewText(markdown).split(" ").length / 220));
}

function SectionHeading({ title, description }) {
  return (
    <div>
      <h2 className="text-2xl font-bold">{title}</h2>
      <p className="mt-1 max-w-2xl text-foreground-soft">{description}</p>
    </div>
  );
}

function Field({ label, htmlFor, children, className = "" }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-foreground-soft">
        {label}
      </label>
      {children}
    </div>
  );
}

function SourceSelect({ id, value, onChange, documents, disabled }) {
  return (
    <Select id={id} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
      <option value="subject">Entire subject</option>
      {documents.map((document) => (
        <option key={document.id} value={document.id}>
          {document.filename}
        </option>
      ))}
    </Select>
  );
}

// −/+ number control that stays within [min, max]
function Stepper({ id, value, onChange, min, max, disabled }) {
  const clamp = (next) => Math.max(min, Math.min(max, next));
  const buttonClass =
    "flex h-full w-11 items-center justify-center text-foreground-soft transition-colors hover:bg-hover hover:text-foreground disabled:opacity-40";

  return (
    <div className="flex h-12 w-fit items-center overflow-hidden rounded-xl border border-border bg-surface">
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        disabled={disabled || value <= min}
        aria-label="Decrease"
        className={buttonClass}
      >
        <Minus size={16} />
      </button>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(clamp(Number(event.target.value) || min))}
        disabled={disabled}
        className="h-full w-11 bg-transparent text-center font-display text-lg font-bold tabular-nums text-foreground outline-none [appearance:textfield] focus-visible:bg-hover [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        disabled={disabled || value >= max}
        aria-label="Increase"
        className={buttonClass}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

function GeneratorPanel({ children, needsMaterial, onGoToDocuments }) {
  return (
    <div className="mt-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
        {children}
      </div>

      {needsMaterial && (
        <p className="mt-4 text-foreground-soft">
          Upload a PDF first.{" "}
          <button type="button" onClick={onGoToDocuments} className="font-semibold text-brand-500 underline underline-offset-4">
            Go to Lectures
          </button>
        </p>
      )}
    </div>
  );
}

// Placeholder row shown while the AI writes something
function GeneratingRow({ label }) {
  return (
    <m.li {...ROW_MOTION} className="relative overflow-hidden py-6">
      <p role="status" className="flex items-center gap-3 font-display text-xl font-bold">
        <Sparkles size={22} className="shrink-0 animate-pulse text-brand-500" />
        {label}
      </p>
      <p className="mt-1 text-foreground-soft">
        Reading through the material. Larger PDFs take a little longer.
      </p>
      <m.span
        aria-hidden="true"
        className="absolute bottom-0 left-0 h-1 w-1/3 bg-marker"
        animate={{ x: ["-100%", "300%"] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
      />
    </m.li>
  );
}

// Reader for the saved summaries. ← and → go through them.
function SummaryReader({ summaries, index, sourceLabel, onGo, onClose }) {
  const summary = summaries[index];
  const scrollRef = useRef(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });

    function handleKeyDown(event) {
      const next = index + ({ ArrowRight: 1, ArrowLeft: -1 }[event.key] || 0);

      if (next !== index && summaries[next]) {
        onGo(summaries[next].id);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [index, summaries, onGo]);

  return (
    <Dialog labelledBy="summary-reader-title" onClose={onClose} className="max-w-3xl">
      <header className="flex items-start gap-3 border-b border-border px-5 py-4 sm:px-8 sm:py-5">
        <div className="min-w-0 flex-1">
          <h2 id="summary-reader-title" className="truncate text-2xl font-bold">
            {sourceLabel(summary)}
          </h2>
          <p className="mt-0.5 text-foreground-soft">
            <span className="capitalize">{summary.summary_type}</span> summary, {readingMinutes(summary.content)} min read
          </p>
        </div>

        <IconButton icon={X} size={20} label="Close summary" onClick={onClose} />
      </header>

      <div ref={scrollRef} tabIndex={0} className="overflow-y-auto overscroll-contain px-5 py-6 outline-none sm:px-8 sm:py-8">
        <m.div key={summary.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
          <MarkdownContent content={summary.content} className="mx-auto max-w-[68ch] sm:text-[17px]" />
        </m.div>
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-border px-3 py-2.5 sm:px-6">
        <CopyButton text={summary.content} />

        {summaries.length > 1 && (
          <div className="flex items-center gap-1 text-sm tabular-nums text-foreground-soft">
            <IconButton icon={ChevronLeft} size={20} label="Previous summary" disabled={index === 0} onClick={() => onGo(summaries[index - 1].id)} />
            {index + 1} of {summaries.length}
            <IconButton icon={ChevronRight} size={20} label="Next summary" disabled={index === summaries.length - 1} onClick={() => onGo(summaries[index + 1].id)} />
          </div>
        )}
      </footer>
    </Dialog>
  );
}

function SubjectWorkspace() {
  const navigate = useNavigate();
  const { subjectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const study = useOutletContext();
  const { progress, subjects } = study;
  const isHere = (item) => Number(item.subject_id) === Number(subjectId);
  const weakTopics = (progress?.weak_topics || [])
    .filter((topic) => isHere(topic) && Number(topic.accuracy_percent) < 80)
    .slice(0, 5);

  const tabRefs = useRef([]);

  const subject = subjects.find((item) => String(item.id) === subjectId);

  // All from the shared cache, so a subject seen before opens at once.
  // The summary reader needs the same array between renders.
  const summaries = useMemo(
    () => study.summaries.filter((summary) => Number(summary.subject_id) === Number(subjectId)),
    [study.summaries, subjectId]
  );
  const subjectDocuments = study.documents.filter(isHere);
  const quizzes = study.quizzes.filter(isHere);
  const flashcardDecks = study.decks.filter(isHere);

  // Not in the list yet may only mean the list is out of date
  const loading = study.loading || (!subject && !study.error && study.checkingSubjects);
  const loadError = !subject && (study.error?.message || "Subject not found.");

  const [summaryScope, setSummaryScope] = useState("subject");
  const [summaryType, setSummaryType] = useState("short");

  const [quizScope, setQuizScope] = useState("subject");
  const [numMcq, setNumMcq] = useState(5);
  const [numWritten, setNumWritten] = useState(2);

  const [flashcardScope, setFlashcardScope] = useState("subject");
  const [numCards, setNumCards] = useState(10);

  const [deletingId, setDeletingId] = useState(null);
  const [deletingSummaryId, setDeletingSummaryId] = useState(null);
  const [deletingQuizId, setDeletingQuizId] = useState(null);
  const [showExamScene, setShowExamScene] = useState(false);
  const [examMinutes, setExamMinutes] = useState(30);
  const [deletingDeckId, setDeletingDeckId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Still true after leaving and coming back
  const startJob = useStartJob();
  const isWriting = useIsWriting();
  const generatingSummary = isWriting(`summary:${subjectId}`);
  const generatingQuiz = isWriting(`quiz:${subjectId}`);
  const generatingFlashcards = isWriting(`deck:${subjectId}`);
  const startingExam = isWriting(`exam:${subjectId}`);

  // PDF open in the side viewer, shaped like an AI citation
  const [viewing, setViewing] = useState(null);
  const closeViewer = useCallback(() => setViewing(null), []);

  // Which side the next panel comes in from
  const [direction, setDirection] = useState(1);

  // Active tab lives in the URL (?tab=quizzes) so it survives reloads
  // and the back button from a quiz returns to the right place.
  const tabParam = searchParams.get("tab");
  const activeTab = TABS.some((tab) => tab.id === tabParam) ? tabParam : "path";

  function selectTab(tabId) {
    const indexOf = (id) => TABS.findIndex((tab) => tab.id === id);

    setDirection(indexOf(tabId) < indexOf(activeTab) ? -1 : 1);
    setViewing(null);
    setSearchParams(tabId === "path" ? {} : { tab: tabId }, { replace: true });
  }

  // The open summary is in the address too, so it can be linked to
  const readSummary = useCallback(
    (summaryId) =>
      setSearchParams(
        (params) => {
          if (summaryId) {
            params.set("summary", summaryId);
          } else {
            params.delete("summary");
          }

          return params;
        },
        { replace: true, preventScrollReset: true }
      ),
    [setSearchParams]
  );

  const documentNameById = Object.fromEntries(subjectDocuments.map((document) => [document.id, document.filename]));

  function summarySourceLabel(summary) {
    if (!summary.document_id) {
      return "Entire subject";
    }

    return (
      documentNameById[summary.document_id] ||
      "Deleted document"
    );
  }

  function resetMessages() {
    setError("");
    setSuccess("");
  }

  // Called by the dropzone, which shows what went wrong itself
  async function handleUpload(file) {
    const result = await uploadPdf(file, subjectId);

    refreshStudyData();

    return result;
  }

  async function handleDeleteDocument(document) {
    const confirmed = await confirmAction({
      title: "Delete this PDF?",
      text: `"${document.filename}" will be removed, and the AI can no longer read it.`,
      action: "Delete PDF",
    });

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(document.id);
      resetMessages();

      await deleteDocument(document.id);

      setViewing(null);

      updateList("documents", (current) => current.filter((item) => item.id !== document.id));
      refreshStudyData();

      setSuccess(`${document.filename} deleted.`);
    } catch (err) {
      setError(
        err.message ||
          "Could not delete document."
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleGenerateSummary() {
    try {
      resetMessages();

      const documentId =
        summaryScope === "subject"
          ? null
          : summaryScope;

      const result = await startJob({
        key: `summary:${subjectId}`,
        title: `Summary: ${subject.name}`,
        action: "Read",
        work: () => generateSummary(subjectId, documentId, summaryType),
        link: (made) => `/subjects/${subjectId}?tab=summaries&summary=${made.summary.id}`,
        onDone: ({ summary }) =>
          updateList("summaries", (current) => [{ ...summary, subject_id: Number(subjectId) }, ...current]),
      });

      if (result) {
        readSummary(result.summary.id);
        setSuccess(`Summary generated for ${result.source}.`);
      }
    } catch (err) {
      setError(
        err.message ||
          "Could not generate summary."
      );
    }
  }

  async function handleDeleteSummary(summaryId) {
    const confirmed = await confirmAction({
      title: "Delete this summary?",
      text: "You can generate another one at any time.",
      action: "Delete summary",
    });

    if (!confirmed) {
      return;
    }

    try {
      setDeletingSummaryId(summaryId);
      resetMessages();

      await deleteSummary(summaryId);

      updateList("summaries", (current) => current.filter((summary) => summary.id !== summaryId));
      refreshStudyData();
    } catch (err) {
      setError(
        err.message ||
          "Could not delete summary."
      );
    } finally {
      setDeletingSummaryId(null);
    }
  }

  async function handleGenerateQuiz() {
    try {
      resetMessages();

      const documentId =
        quizScope === "subject"
          ? null
          : quizScope;

      const result = await startJob({
        key: `quiz:${subjectId}`,
        title: `Quiz: ${subject.name}`,
        action: "Start",
        work: () => generateQuiz(subjectId, documentId, numMcq, numWritten),
        link: (made) => `/subjects/${subjectId}/quizzes/${made.quiz.id}`,
        onDone: ({ quiz }) =>
          updateList("quizzes", (current) => [
            {
              ...quiz,
              subject_id: Number(subjectId),
              total_questions: quiz.questions.length,
              total_attempts: 0,
              best_score_percent: null,
            },
            ...current,
          ]),
      });

      if (result) {
        setSuccess(`Quiz generated for ${result.source}.`);
      }
    } catch (err) {
      setError(
        err.message ||
          "Could not generate quiz."
      );
    }
  }

  async function handleDeleteQuiz(quizId) {
    const confirmed = await confirmAction({
      title: "Delete this quiz?",
      text: "All of its attempts will be removed too.",
      action: "Delete quiz",
    });

    if (!confirmed) {
      return;
    }

    try {
      setDeletingQuizId(quizId);
      resetMessages();

      await deleteQuiz(quizId);
      clearQuizDraft(quizId);

      updateList("quizzes", (current) => current.filter((quiz) => quiz.id !== quizId));
      refreshStudyData();
    } catch (err) {
      setError(
        err.message ||
          "Could not delete quiz."
      );
    } finally {
      setDeletingQuizId(null);
    }
  }

  async function handleStartExam() {
    try {
      setShowExamScene(true);
      resetMessages();

      const result = await startJob({
        key: `exam:${subjectId}`,
        title: `Practice exam: ${subject.name}`,
        action: "Start",
        work: () => startExam(subjectId, 15, examMinutes),
        link: (made) => `/subjects/${subjectId}/quizzes/${made.quiz.id}`,
      });

      if (result) {
        navigate(`/subjects/${subjectId}/quizzes/${result.quiz.id}`, { viewTransition: true });
      }
    } catch (err) {
      setError(
        err.message ||
          "Could not generate exam."
      );
      setShowExamScene(false);
    }
  }

  async function handleGenerateFlashcards() {
    try {
      resetMessages();

      const documentId =
        flashcardScope === "subject"
          ? null
          : flashcardScope;

      const result = await startJob({
        key: `deck:${subjectId}`,
        title: `Flashcards: ${subject.name}`,
        action: "Study",
        work: () => generateFlashcards(subjectId, documentId, numCards),
        link: (made) => `/subjects/${subjectId}/flashcards/${made.deck.id}`,
        onDone: ({ deck }) =>
          updateList("decks", (current) => [
            {
              ...deck,
              subject_id: Number(subjectId),
              total_cards: deck.cards.length,
              known_cards: 0,
              due_cards: deck.cards.length,
            },
            ...current,
          ]),
      });

      if (result) {
        setSuccess(`Flashcards generated for ${result.source}.`);
      }
    } catch (err) {
      setError(
        err.message ||
          "Could not generate flashcards."
      );
    }
  }

  async function handleDeleteFlashcardDeck(deckId) {
    const confirmed = await confirmAction({
      title: "Delete this deck?",
      text: "Its cards, and which ones you know, will be removed.",
      action: "Delete deck",
    });

    if (!confirmed) {
      return;
    }

    try {
      setDeletingDeckId(deckId);
      resetMessages();

      await deleteFlashcardDeck(deckId);

      updateList("decks", (current) => current.filter((deck) => deck.id !== deckId));
      refreshStudyData();
    } catch (err) {
      setError(
        err.message ||
          "Could not delete flashcard deck."
      );
    } finally {
      setDeletingDeckId(null);
    }
  }

  // Arrow keys move between tabs (WAI-ARIA tabs pattern)
  function handleTabKeyDown(event, index) {
    const offset = { ArrowRight: 1, ArrowLeft: -1 }[event.key];

    if (!offset) {
      return;
    }

    event.preventDefault();

    const next = (index + offset + TABS.length) % TABS.length;

    selectTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  }

  const noMaterial = subjectDocuments.length === 0;

  const tabCounts = {
    documents: subjectDocuments.length,
    summaries: summaries.length,
    quizzes: quizzes.length,
    flashcards: flashcardDecks.length,
  };

  const dueCards = flashcardDecks.reduce((sum, deck) => sum + Number(deck.due_cards || 0), 0);

  const readingIndex = summaries.findIndex((summary) => String(summary.id) === searchParams.get("summary"));

  function renderDocuments() {
    return (
      <>
        <SectionHeading
          title="Lecture PDFs"
          description="Everything the AI tutor, summaries, quizzes and flashcards read from."
        />

        <div className="mt-5">
          <PdfDropzone compact={!noMaterial} onUpload={handleUpload} />
        </div>

        {!noMaterial && (
          <ul className={LIST_CLASS}>
            <AnimatePresence initial={false}>
              {subjectDocuments.map((document) => (
                <DocumentRow
                  key={document.id}
                  document={document}
                  onAsk={() => navigate(`/ai-assistant?document=${document.id}`, { viewTransition: true })}
                  onView={(from) => setViewing({ document_id: document.id, filename: document.filename, page: 1, snippet: null, from })}
                  onDelete={() => handleDeleteDocument(document)}
                  deleting={deletingId === document.id}
                />
              ))}
            </AnimatePresence>
          </ul>
        )}
      </>
    );
  }

  function renderSummaries() {
    return (
      <>
        <SectionHeading
          title="Summaries"
          description="A short or detailed summary of one PDF, or of everything in this subject."
        />

        <GeneratorPanel needsMaterial={noMaterial} onGoToDocuments={() => selectTab("documents")}>
          <Field label="Source" htmlFor="summary-source" className="min-w-0 flex-1">
            <SourceSelect
              id="summary-source"
              value={summaryScope}
              onChange={setSummaryScope}
              documents={subjectDocuments}
              disabled={generatingSummary || noMaterial}
            />
          </Field>

          <Segmented
            label="Summary length"
            options={SUMMARY_LENGTHS}
            value={summaryType}
            onChange={setSummaryType}
            disabled={generatingSummary}
          />

          <TactileButton
            icon={Sparkles}
            onClick={handleGenerateSummary}
            loading={generatingSummary}
            disabled={noMaterial}
          >
            {generatingSummary ? "Generating..." : "Generate summary"}
          </TactileButton>
        </GeneratorPanel>

        {summaries.length === 0 && !generatingSummary ? (
          <div className="mt-5">
            <EmptyState
              icon={ScrollText}
              title="No summaries yet"
              description="Generate your first one above. It stays here to reread anytime."
            />
          </div>
        ) : (
          <ul className={LIST_CLASS}>
            <AnimatePresence initial={false}>
              {generatingSummary && <GeneratingRow key="generating" label="Writing your summary" />}

              {summaries.map((summary) => (
                <m.li key={summary.id} {...ROW_MOTION} className={ROW_CLASS}>
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words text-lg font-bold">
                      <button
                        type="button"
                        onClick={() => readSummary(summary.id)}
                        className="text-left underline-offset-4 hover:underline"
                      >
                        {summarySourceLabel(summary)}
                      </button>
                    </h3>
                    <p className="mt-0.5 text-[15px] text-muted-foreground">
                      <span className="capitalize">{summary.summary_type}</span>, {readingMinutes(summary.content)} min read, {formatDate(summary.created_at)}
                    </p>
                    <p className="mt-2 line-clamp-2 max-w-3xl leading-relaxed text-foreground-soft">
                      {previewText(summary.content)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <TactileButton size="sm" icon={BookOpenText} onClick={() => readSummary(summary.id)}>
                      Read
                    </TactileButton>

                    <IconButton
                      icon={Trash2}
                      tone="danger"
                      label="Delete summary"
                      onClick={() => handleDeleteSummary(summary.id)}
                      disabled={deletingSummaryId === summary.id}
                    />
                  </div>
                </m.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </>
    );
  }

  function renderQuizzes() {
    return (
      <>
        <section className="lit-band flex flex-col gap-6 py-7 sm:flex-row sm:items-center sm:justify-between sm:py-8">
          <div className="flex items-start gap-5">
            <GraduationCap size={40} strokeWidth={1.6} className="shrink-0 text-brand-500 max-sm:hidden" />
            <div>
              <h2 className="text-2xl font-bold">Sit a practice exam</h2>
              <p className="mt-1 max-w-lg text-foreground-soft">
                15 questions across the whole subject, weighted toward topics you've struggled with.
              </p>

              <Segmented
                label="Time limit"
                options={EXAM_TIMES}
                value={examMinutes}
                onChange={setExamMinutes}
                disabled={startingExam}
                className="mt-5 sm:w-fit"
              />
            </div>
          </div>
          <TactileButton
            icon={Play}
            variant="accent"
            size="lg"
            onClick={handleStartExam}
            loading={startingExam}
            disabled={noMaterial}
            className="shrink-0"
          >
            {startingExam ? "Writing your exam..." : "Start exam"}
          </TactileButton>
        </section>

        <div className="mt-10">
          <SectionHeading
            title="Practice quizzes"
            description="Multiple choice and written questions from one PDF, or from everything in this subject."
          />
        </div>

        <GeneratorPanel needsMaterial={noMaterial} onGoToDocuments={() => selectTab("documents")}>
          <Field label="Source" htmlFor="quiz-source" className="min-w-0 flex-1">
            <SourceSelect
              id="quiz-source"
              value={quizScope}
              onChange={setQuizScope}
              documents={subjectDocuments}
              disabled={generatingQuiz || noMaterial}
            />
          </Field>

          <div className="flex gap-4">
            <Field label="Multiple choice" htmlFor="quiz-mcq">
              <Stepper id="quiz-mcq" value={numMcq} onChange={setNumMcq} min={0} max={10} disabled={generatingQuiz} />
            </Field>

            <Field label="Written" htmlFor="quiz-written">
              <Stepper id="quiz-written" value={numWritten} onChange={setNumWritten} min={0} max={10} disabled={generatingQuiz} />
            </Field>
          </div>

          <TactileButton
            icon={Sparkles}
            onClick={handleGenerateQuiz}
            loading={generatingQuiz}
            disabled={noMaterial || numMcq + numWritten < 1}
          >
            {generatingQuiz ? "Generating..." : "Generate quiz"}
          </TactileButton>
        </GeneratorPanel>

        {quizzes.length === 0 && !generatingQuiz ? (
          <div className="mt-5">
            <EmptyState
              icon={GraduationCap}
              title="No quizzes yet"
              description="Generate a practice quiz above, or start a full exam."
            />
          </div>
        ) : (
          <ul className={LIST_CLASS}>
            <AnimatePresence initial={false}>
              {generatingQuiz && <GeneratingRow key="generating" label="Writing your questions" />}

              {quizzes.map((quiz) => {
                const attempted = Number(quiz.total_attempts) > 0;

                return (
                  <m.li key={quiz.id} {...ROW_MOTION} className={ROW_CLASS}>
                    <div className="flex min-w-0 flex-1 items-center gap-5">
                      <ScoreRing
                        id={`quiz:${quiz.id}`}
                        value={attempted ? quiz.best_score_percent : null}
                        size={60}
                        stroke={10}
                        label="Best score"
                      />

                      <div className="min-w-0">
                        <h3 className="break-words text-lg font-bold">
                          <SharedTitle to={`/subjects/${subjectId}/quizzes/${quiz.id}`}>{quiz.title}</SharedTitle>
                        </h3>
                        <p className="mt-0.5 text-[15px] text-foreground-soft">
                          {quiz.is_exam ? "Exam, " : ""}
                          {plural(quiz.total_questions, "question")}
                          {quiz.time_limit_minutes ? ` in ${plural(quiz.time_limit_minutes, "minute")}` : ""}, {formatDate(quiz.created_at)}.{" "}
                          {attempted ? `Best of ${plural(quiz.total_attempts, "attempt")}.` : "Not attempted yet."}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <TactileButton
                        size="sm"
                        variant={attempted ? "secondary" : "primary"}
                        icon={Play}
                        onClick={() => navigate(`/subjects/${subjectId}/quizzes/${quiz.id}`, { viewTransition: true })}
                      >
                        {attempted ? "Retake" : "Start"}
                      </TactileButton>

                      <IconButton
                        icon={Trash2}
                        tone="danger"
                        label={`Delete ${quiz.title}`}
                        onClick={() => handleDeleteQuiz(quiz.id)}
                        disabled={deletingQuizId === quiz.id}
                      />
                    </div>
                  </m.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </>
    );
  }

  function renderFlashcards() {
    return (
      <>
        <SectionHeading
          title="Flashcard decks"
          description="Question-and-answer cards from one PDF, or from everything in this subject."
        />

        <GeneratorPanel needsMaterial={noMaterial} onGoToDocuments={() => selectTab("documents")}>
          <Field label="Source" htmlFor="deck-source" className="min-w-0 flex-1">
            <SourceSelect
              id="deck-source"
              value={flashcardScope}
              onChange={setFlashcardScope}
              documents={subjectDocuments}
              disabled={generatingFlashcards || noMaterial}
            />
          </Field>

          <Field label="Cards" htmlFor="deck-cards">
            <Stepper id="deck-cards" value={numCards} onChange={setNumCards} min={1} max={25} disabled={generatingFlashcards} />
          </Field>

          <TactileButton
            icon={Sparkles}
            onClick={handleGenerateFlashcards}
            loading={generatingFlashcards}
            disabled={noMaterial}
          >
            {generatingFlashcards ? "Generating..." : "Generate flashcards"}
          </TactileButton>
        </GeneratorPanel>

        {flashcardDecks.length === 0 && !generatingFlashcards ? (
          <div className="mt-5">
            <EmptyState
              icon={Layers}
              title="No flashcard decks yet"
              description="Generate your first deck above and study it with flip cards."
            />
          </div>
        ) : (
          <ul className={LIST_CLASS}>
            <AnimatePresence initial={false}>
              {generatingFlashcards && <GeneratingRow key="generating" label="Writing your flashcards" />}

              {flashcardDecks.map((deck) => {
                const total = Number(deck.total_cards) || 0;
                const known = Number(deck.known_cards) || 0;
                const due = Number(deck.due_cards) || 0;
                const percent = total > 0 ? (known / total) * 100 : 0;

                return (
                  <m.li key={deck.id} {...ROW_MOTION} className={ROW_CLASS}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h3 className="min-w-0 break-words text-lg font-bold">
                          <SharedTitle to={`/subjects/${subjectId}/flashcards/${deck.id}`}>{deck.title}</SharedTitle>
                        </h3>
                        {due > 0 && (
                          <span className="rounded-full bg-marker px-2.5 py-0.5 text-sm font-bold text-ink">
                            {due} due today
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[15px] text-foreground-soft">
                        {known} of {total} known, {due === 0 && deck.next_review_at
                          ? `next review ${formatUpcoming(deck.next_review_at)}`
                          : formatDate(deck.created_at)}
                      </p>
                      <Meter value={percent} tone="bg-emerald-500" className="mt-3 max-w-lg" />
                    </div>

                    <div className="flex items-center gap-2">
                      <TactileButton
                        size="sm"
                        variant={due === 0 ? "secondary" : "primary"}
                        icon={due === 0 ? CheckCircle2 : Play}
                        onClick={() => navigate(`/subjects/${subjectId}/flashcards/${deck.id}`, { viewTransition: true })}
                      >
                        {due === 0 ? "Practise" : "Study"}
                      </TactileButton>

                      <IconButton
                        icon={Trash2}
                        tone="danger"
                        label={`Delete ${deck.title}`}
                        onClick={() => handleDeleteFlashcardDeck(deck.id)}
                        disabled={deletingDeckId === deck.id}
                      />
                    </div>
                  </m.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </>
    );
  }

  const path = buildStudyPath({
    documents: subjectDocuments,
    summaries,
    decks: flashcardDecks,
    quizzes,
  });

  function renderPath() {
    const goTo = (stage) => selectTab(stage.tab);

    return (
      <div className="space-y-10">
        <div className="sm:px-4">
          <LearningPath
            id={Number(subjectId)}
            stages={path.stages}
            currentKey={path.next?.key}
            label={`Learning path for ${subject?.name}`}
            onSelect={goTo}
          />
        </div>

        <NextStep path={path} onGo={goTo} />

        {weakTopics.length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-bold">Topics to strengthen</h2>
            <BarRows
              label="Quiz accuracy by topic"
              max={100}
              rows={weakTopics.map((topic) => ({
                key: topic.topic,
                label: topic.topic,
                value: Number(topic.accuracy_percent),
                display: `${Math.round(topic.accuracy_percent)}%`,
                bar: TONE_BAR[scoreTone(Number(topic.accuracy_percent))],
              }))}
            />
          </section>
        )}
      </div>
    );
  }

  const PANELS = {
    path: renderPath,
    documents: renderDocuments,
    summaries: renderSummaries,
    quizzes: renderQuizzes,
    flashcards: renderFlashcards,
  };

  return (
    <div style={subjectStyle(subjectId)}>
      <PageHeader
        badge={subject && <SubjectBadge subject={subject} className="h-14 w-14 text-xl sm:h-18 sm:w-18 sm:text-2xl" />}
        title={subject?.name || "Subject"}
        description={subject?.description}
        actions={
          !loading &&
          subject && (
            <div className="sm:w-60">
              <p className="mb-2 text-foreground-soft">
                {path.doneCount === path.stages.length
                  ? "Path complete"
                  : `${path.doneCount} of ${path.stages.length} steps done`}
              </p>
              <PathBar path={path} />
            </div>
          )
        }
      />

      <PageBody>
        {loading ? (
          <Loading label="Loading this subject">
            <WorkspaceSkeleton tab={activeTab} />
          </Loading>
        ) : loadError ? (
          <Alert onRetry={refreshStudyData}>{loadError}</Alert>
        ) : (
          <>
            <div className="dock sticky top-17 z-20 overflow-hidden rounded-2xl border lg:top-3">
              <TabStrip label="Study studio sections" active={activeTab}>
                {TABS.map((tab, index) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  const count = tabCounts[tab.id];

                  return (
                    <button
                      key={tab.id}
                      ref={(element) => {
                        tabRefs.current[index] = element;
                      }}
                      type="button"
                      role="tab"
                      id={`studio-tab-${tab.id}`}
                      aria-selected={active}
                      aria-controls={`studio-panel-${tab.id}`}
                      tabIndex={active ? 0 : -1}
                      onClick={() => selectTab(tab.id)}
                      onKeyDown={(event) => handleTabKeyDown(event, index)}
                      className={`relative flex h-11 shrink-0 grow items-center justify-center whitespace-nowrap rounded-xl px-4 font-semibold transition-colors ${
                        active ? "text-white" : "text-foreground-soft hover:bg-foreground/5 hover:text-foreground"
                      }`}
                    >
                      {active && (
                        <m.span
                          layoutId="studio-tab"
                          className="absolute inset-0 rounded-xl bg-subject"
                          transition={{ type: "spring", stiffness: 420, damping: 36 }}
                        />
                      )}
                      <span className="relative flex items-center gap-2">
                        <Icon size={18} />
                        {tab.label}
                        {tab.id === "flashcards" && dueCards > 0 ? (
                          <span className="rounded-full bg-marker px-2 text-sm font-bold tabular-nums text-ink">{dueCards} due</span>
                        ) : count > 0 && (
                          <span className={`text-sm font-normal tabular-nums ${active ? "text-white" : "text-muted-foreground"}`}>{count}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </TabStrip>
            </div>

            <AnimatePresence initial={false}>
              {(error || success) && (
                <m.div
                  key={error ? `error:${error}` : `success:${success}`}
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-5"
                >
                  <Alert tone={error ? "error" : "success"} onDismiss={resetMessages}>{error || success}</Alert>
                </m.div>
              )}
            </AnimatePresence>

            {/* Panels slide in from the side their tab is on */}
            <div className="overflow-x-clip pt-6 sm:pt-8">
              {/* The tutor stays mounted so the conversation survives
                  switching tabs; it's just hidden when inactive. */}
              <m.div
                role="tabpanel"
                id="studio-panel-tutor"
                aria-labelledby="studio-tab-tutor"
                hidden={activeTab !== "tutor"}
                initial={false}
                animate={activeTab === "tutor" ? { opacity: 1, x: 0 } : { opacity: 0, x: direction * 36 }}
                transition={PANEL_SPRING}
              >
                <AiChatPanel
                  key={subjectId}
                  scopeType="subject"
                  scopeId={subjectId}
                  contextLabel={subject?.name || "This Subject"}
                  hasMaterial={!noMaterial}
                  visible={activeTab === "tutor"}
                  className="h-[max(30rem,calc(100dvh-8rem))]"
                />
              </m.div>

              {activeTab !== "tutor" && (
                <m.div
                  key={activeTab}
                  role="tabpanel"
                  id={`studio-panel-${activeTab}`}
                  aria-labelledby={`studio-tab-${activeTab}`}
                  initial={{ opacity: 0, x: direction * 36 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={PANEL_SPRING}
                >
                  {PANELS[activeTab]()}
                </m.div>
              )}
            </div>
          </>
        )}
      </PageBody>

      <WritingScene
        open={showExamScene}
        title="Writing your exam"
        detail={`Reading every lecture in ${subject?.name || "this subject"} to write 15 questions.`}
      />

      <AnimatePresence>
        {readingIndex >= 0 && (
          <SummaryReader
            key="summary-reader"
            summaries={summaries}
            index={readingIndex}
            sourceLabel={summarySourceLabel}
            onGo={readSummary}
            onClose={() => readSummary(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {viewing && <CitationViewer key="pdf-viewer" citation={viewing} onClose={closeViewer} />}
      </AnimatePresence>
    </div>
  );
}

export default SubjectWorkspace;
