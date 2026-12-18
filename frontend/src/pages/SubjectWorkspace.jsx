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
  getDocuments,
  getFlashcardDecks,
  getQuizzes,
  getSubject,
  getSummaries,
  startExam,
  uploadPdf,
} from "../api/api";
import { refreshStudyData } from "../api/queries";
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
import SubjectBadge from "../components/ui/SubjectBadge";
import TactileButton from "../components/ui/TactileButton";
import { formatDate, formatUpcoming, plural, scoreTone, TONE_BAR } from "../components/ui/helpers";
import { confirmAction } from "../lib/confirm";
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
  "flex flex-col gap-4 p-4 transition-colors hover:bg-hover sm:p-5 md:flex-row md:items-center md:gap-8";

const LIST_CLASS = "panel mt-5 divide-y divide-border overflow-hidden";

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
    <div className="panel mt-5 p-4 sm:p-5">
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
    <m.li {...ROW_MOTION} className="relative overflow-hidden p-5 sm:p-6">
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

  const { progress, subjects } = useOutletContext();
  const weakTopics = (progress?.weak_topics || [])
    .filter(
      (topic) =>
        Number(topic.subject_id) === Number(subjectId) &&
        Number(topic.accuracy_percent) < 80
    )
    .slice(0, 5);

  const tabRefs = useRef([]);

  const [subject, setSubject] = useState(null);
  // The sidebar's copy fills the header until this page's own has loaded
  const shownSubject = subject || subjects.find((item) => String(item.id) === subjectId);

  const [documents, setDocuments] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [flashcardDecks, setFlashcardDecks] = useState([]);

  const [summaryScope, setSummaryScope] = useState("subject");
  const [summaryType, setSummaryType] = useState("short");
  const [readingSummaryId, setReadingSummaryId] = useState(null);

  const [quizScope, setQuizScope] = useState("subject");
  const [numMcq, setNumMcq] = useState(5);
  const [numWritten, setNumWritten] = useState(2);

  const [flashcardScope, setFlashcardScope] = useState("subject");
  const [numCards, setNumCards] = useState(10);

  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [generatingSummary, setGeneratingSummary] = useState(false);
  const [deletingSummaryId, setDeletingSummaryId] = useState(null);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [deletingQuizId, setDeletingQuizId] = useState(null);
  const [startingExam, setStartingExam] = useState(false);
  const [examMinutes, setExamMinutes] = useState(30);
  const [generatingFlashcards, setGeneratingFlashcards] = useState(false);
  const [deletingDeckId, setDeletingDeckId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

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

  // On phones the tab bar scrolls sideways; keep the active tab visible
  useEffect(() => {
    const tab = tabRefs.current[TABS.findIndex((item) => item.id === activeTab)];

    tab?.parentElement.scrollTo({ left: tab.offsetLeft - 20 });
  }, [activeTab, loading]);

  const subjectDocuments = useMemo(() => {
    return documents.filter(
      (document) =>
        Number(document.subject_id) === Number(subjectId)
    );
  }, [documents, subjectId]);

  const documentNameById = useMemo(() => {
    const map = {};

    for (const document of subjectDocuments) {
      map[document.id] = document.filename;
    }

    return map;
  }, [subjectDocuments]);

  function summarySourceLabel(summary) {
    if (!summary.document_id) {
      return "Entire subject";
    }

    return (
      documentNameById[summary.document_id] ||
      "Deleted document"
    );
  }

  useEffect(() => {
    // Ignore responses that arrive after the user has already
    // switched to a different subject.
    let cancelled = false;

    async function loadWorkspace() {
      try {
        setError("");

        const [subjectData, documentsData, summariesData, quizzesData, decksData] =
          await Promise.all([
            getSubject(subjectId),
            getDocuments(),
            getSummaries(subjectId),
            getQuizzes(subjectId),
            getFlashcardDecks(subjectId),
          ]);

        if (cancelled) {
          return;
        }

        setSubject(subjectData.subject);
        setDocuments(documentsData.documents || []);
        setSummaries(summariesData.summaries || []);
        setQuizzes(quizzesData.quizzes || []);
        setFlashcardDecks(decksData.decks || []);
      } catch (err) {
        if (!cancelled) {
          setError(
            err.message ||
              "Could not load subject workspace."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadWorkspace();

    return () => {
      cancelled = true;
    };
  }, [subjectId]);

  // Keep the sidebar and Home in step with changes made here
  const contentKey = [documents, summaries, quizzes, flashcardDecks]
    .map((items) => items.length)
    .join();

  useEffect(() => {
    if (!loading) {
      refreshStudyData();
    }
  }, [loading, contentKey]);

  function resetMessages() {
    setError("");
    setSuccess("");
  }

  // Called by the dropzone; resolves true when the upload worked
  async function handleUpload(file) {
    try {
      resetMessages();

      await uploadPdf(file, subjectId);

      const documentsData = await getDocuments();

      setDocuments(documentsData.documents || []);

      return true;
    } catch (err) {
      setError(
        err.message ||
          "Could not upload PDF."
      );

      return false;
    }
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

      setDocuments((current) =>
        current.filter(
          (item) => item.id !== document.id
        )
      );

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
      setGeneratingSummary(true);
      resetMessages();

      const documentId =
        summaryScope === "subject"
          ? null
          : summaryScope;

      const result = await generateSummary(
        subjectId,
        documentId,
        summaryType
      );

      setSummaries((current) => [
        result.summary,
        ...current,
      ]);

      setReadingSummaryId(result.summary.id);

      setSuccess(
        `Summary generated for ${result.source}.`
      );
    } catch (err) {
      setError(
        err.message ||
          "Could not generate summary."
      );
    } finally {
      setGeneratingSummary(false);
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

      setSummaries((current) =>
        current.filter(
          (summary) => summary.id !== summaryId
        )
      );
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
      setGeneratingQuiz(true);
      resetMessages();

      const documentId =
        quizScope === "subject"
          ? null
          : quizScope;

      const result = await generateQuiz(
        subjectId,
        documentId,
        numMcq,
        numWritten
      );

      setQuizzes((current) => [
        {
          ...result.quiz,
          total_questions: result.quiz.questions.length,
          total_attempts: 0,
          best_score_percent: null,
        },
        ...current,
      ]);

      setSuccess(
        `Quiz generated for ${result.source}.`
      );
    } catch (err) {
      setError(
        err.message ||
          "Could not generate quiz."
      );
    } finally {
      setGeneratingQuiz(false);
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

      setQuizzes((current) =>
        current.filter(
          (quiz) => quiz.id !== quizId
        )
      );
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
      setStartingExam(true);
      resetMessages();

      const result = await startExam(subjectId, 15, examMinutes);

      navigate(
        `/subjects/${subjectId}/quizzes/${result.quiz.id}`
      );
    } catch (err) {
      setError(
        err.message ||
          "Could not generate exam."
      );
      setStartingExam(false);
    }
  }

  async function handleGenerateFlashcards() {
    try {
      setGeneratingFlashcards(true);
      resetMessages();

      const documentId =
        flashcardScope === "subject"
          ? null
          : flashcardScope;

      const result = await generateFlashcards(
        subjectId,
        documentId,
        numCards
      );

      setFlashcardDecks((current) => [
        {
          ...result.deck,
          total_cards: result.deck.cards.length,
          known_cards: 0,
          due_cards: result.deck.cards.length,
        },
        ...current,
      ]);

      setSuccess(
        `Flashcards generated for ${result.source}.`
      );
    } catch (err) {
      setError(
        err.message ||
          "Could not generate flashcards."
      );
    } finally {
      setGeneratingFlashcards(false);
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

      setFlashcardDecks((current) =>
        current.filter(
          (deck) => deck.id !== deckId
        )
      );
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

  const readingIndex = summaries.findIndex((summary) => summary.id === readingSummaryId);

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
                  onAsk={() => navigate(`/ai-assistant?document=${document.id}`)}
                  onView={() => setViewing({ document_id: document.id, filename: document.filename, page: 1, snippet: null })}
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
                        onClick={() => setReadingSummaryId(summary.id)}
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
                    <TactileButton size="sm" icon={BookOpenText} onClick={() => setReadingSummaryId(summary.id)}>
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
        <section className="flex flex-col gap-5 rounded-3xl bg-primary p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="flex items-start gap-5">
            <GraduationCap size={40} strokeWidth={1.6} className="shrink-0 max-sm:hidden" />
            <div>
              <h2 className="text-2xl font-bold">Sit a practice exam</h2>
              <p className="mt-1 max-w-lg text-white/95">
                15 questions across the whole subject, weighted toward topics you've struggled with.
              </p>

              <div role="group" aria-label="Time limit" className="mt-4 flex flex-wrap gap-2">
                {EXAM_TIMES.map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={option.value === examMinutes}
                    onClick={() => setExamMinutes(option.value)}
                    disabled={startingExam}
                    className={`h-10 rounded-xl px-3.5 text-[15px] font-semibold transition-colors ${
                      option.value === examMinutes
                        ? "bg-white text-ink"
                        : "bg-white/15 text-white hover:bg-white/25"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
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
            {startingExam ? "Preparing exam..." : "Start exam"}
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
                        value={attempted ? quiz.best_score_percent : null}
                        size={60}
                        stroke={10}
                        label="Best score"
                      />

                      <div className="min-w-0">
                        <h3 className="break-words text-lg font-bold">{quiz.title}</h3>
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
                        onClick={() => navigate(`/subjects/${subjectId}/quizzes/${quiz.id}`)}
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
                        <h3 className="min-w-0 break-words text-lg font-bold">{deck.title}</h3>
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
                        onClick={() => navigate(`/subjects/${subjectId}/flashcards/${deck.id}`)}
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
      <div className="space-y-5">
        <div className="panel p-5 sm:p-8">
          <LearningPath
            stages={path.stages}
            currentKey={path.next?.key}
            label={`Learning path for ${shownSubject?.name}`}
            onSelect={goTo}
          />
        </div>

        <NextStep path={path} onGo={goTo} />

        {weakTopics.length > 0 && (
          <section className="panel p-5 sm:p-7">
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
    <div>
      <PageHeader
        badge={shownSubject && <SubjectBadge subject={shownSubject} className="h-14 w-14 text-xl sm:h-18 sm:w-18 sm:text-2xl" />}
        title={shownSubject?.name || "Subject"}
        description={shownSubject?.description}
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
          <div className="space-y-5" aria-busy="true">
            <div className="skeleton h-15" />
            <div className="skeleton h-80" />
          </div>
        ) : error && !subject ? (
          <Alert>{error}</Alert>
        ) : (
          <>
            <div
              role="tablist"
              aria-label="Study studio sections"
              className="panel sticky top-17 z-20 flex gap-1 overflow-x-auto p-1.5 [scrollbar-width:none] lg:top-3"
            >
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
                        className="absolute inset-0 rounded-xl bg-primary"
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

      <AnimatePresence>
        {readingIndex >= 0 && (
          <SummaryReader
            key="summary-reader"
            summaries={summaries}
            index={readingIndex}
            sourceLabel={summarySourceLabel}
            onGo={setReadingSummaryId}
            onClose={() => setReadingSummaryId(null)}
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
