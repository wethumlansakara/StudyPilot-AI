import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FileText } from "lucide-react";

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
import Navbar from "../components/Navbar";
import AiChatPanel from "../components/AiChatPanel";
import MarkdownContent from "../components/MarkdownContent";

function SubjectWorkspace() {
  const navigate = useNavigate();
  const { subjectId } = useParams();

  const fileInputRef = useRef(null);

  const [subject, setSubject] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [flashcardDecks, setFlashcardDecks] = useState([]);

  const [selectedFile, setSelectedFile] = useState(null);

  const [summaryScope, setSummaryScope] = useState("subject");
  const [summaryType, setSummaryType] = useState("short");
  const [expandedSummaryId, setExpandedSummaryId] = useState(null);

  const [quizScope, setQuizScope] = useState("subject");
  const [numMcq, setNumMcq] = useState(5);
  const [numWritten, setNumWritten] = useState(2);

  const [flashcardScope, setFlashcardScope] = useState("subject");
  const [numCards, setNumCards] = useState(10);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [generatingSummary, setGeneratingSummary] = useState(false);
  const [deletingSummaryId, setDeletingSummaryId] = useState(null);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [deletingQuizId, setDeletingQuizId] = useState(null);
  const [startingExam, setStartingExam] = useState(false);
  const [generatingFlashcards, setGeneratingFlashcards] = useState(false);
  const [deletingDeckId, setDeletingDeckId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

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

  function formatSummaryDate(value) {
    if (!value) {
      return "";
    }

    return new Date(value).toLocaleString();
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

        setDocuments(
          documentsData.documents || []
        );

        setSummaries(
          summariesData.summaries || []
        );

        setQuizzes(
          quizzesData.quizzes || []
        );

        setFlashcardDecks(
          decksData.decks || []
        );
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

  function handleFileChange(event) {
    setError("");
    setSuccess("");

    const file =
      event.target.files?.[0];

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      setSelectedFile(null);
      setError(
        "Please select a PDF file."
      );

      event.target.value = "";
      return;
    }

    setSelectedFile(file);
  }

  async function handleUpload() {
    if (!selectedFile) {
      setError(
        "Please choose a PDF first."
      );
      return;
    }

    try {
      setUploading(true);
      setError("");
      setSuccess("");

      const result = await uploadPdf(
        selectedFile,
        subjectId
      );

      setSuccess(
        `${result.filename} uploaded successfully.`
      );

      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      const documentsData =
        await getDocuments();

      setDocuments(
        documentsData.documents || []
      );
    } catch (err) {
      setError(
        err.message ||
          "Could not upload PDF."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteDocument(
    documentId,
    filename
  ) {
    const confirmed = window.confirm(
      `Delete "${filename}"?`
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(documentId);
      setError("");
      setSuccess("");

      await deleteDocument(
        documentId
      );

      setDocuments((current) =>
        current.filter(
          (document) =>
            document.id !== documentId
        )
      );

      setSuccess(
        `${filename} deleted successfully.`
      );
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
      setError("");
      setSuccess("");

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

      setExpandedSummaryId(
        result.summary.id
      );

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

  async function handleDeleteSummary(
    summaryId
  ) {
    const confirmed = window.confirm(
      "Delete this summary?"
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingSummaryId(summaryId);
      setError("");
      setSuccess("");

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
      setError("");
      setSuccess("");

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

  async function handleDeleteQuiz(
    quizId
  ) {
    const confirmed = window.confirm(
      "Delete this quiz and all of its attempts?"
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingQuizId(quizId);
      setError("");
      setSuccess("");

      await deleteQuiz(quizId);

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
      setError("");
      setSuccess("");

      const result = await startExam(subjectId, 15);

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
      setError("");
      setSuccess("");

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

  async function handleDeleteFlashcardDeck(
    deckId
  ) {
    const confirmed = window.confirm(
      "Delete this flashcard deck?"
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingDeckId(deckId);
      setError("");
      setSuccess("");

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

  return (
    <div className="min-h-screen bg-page text-foreground">
      <Navbar />

      {/* Main */}
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">

        {loading ? (
          <p className="text-foreground-soft">
            Loading subject workspace...
          </p>
        ) : error && !subject ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-400">
            {error}
          </div>
        ) : (
          <>

            {/* Subject Header */}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
                Subject Workspace
              </p>

              <h2 className="mt-2 text-3xl font-bold">
                {subject?.name}
              </h2>

              <p className="mt-2 max-w-2xl text-foreground-soft">
                {subject?.description ||
                  "Upload lecture materials and ask StudyPilot AI questions from this subject."}
              </p>
            </div>

            {/* Messages */}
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

            {/* Workspace Grid */}
            <div className="mt-10 grid gap-6 lg:grid-cols-2">

              {/* Study Materials */}
              <section className="rounded-2xl border border-border bg-surface p-6">

                <div className="flex items-start justify-between gap-4">

                  <div>
                    <p className="text-sm font-semibold uppercase tracking-wider text-indigo-500">
                      Study Materials
                    </p>

                    <h3 className="mt-2 text-xl font-bold">
                      Lecture PDFs
                    </h3>

                    <p className="mt-2 text-sm text-muted-foreground">
                      Upload PDFs for this subject.
                    </p>
                  </div>

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-500">
                    <FileText size={20} />
                  </div>

                </div>

                {/* Upload Box */}
                <div className="mt-6 rounded-xl border border-dashed border-border p-5">

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={handleFileChange}
                    disabled={uploading}
                    className="block w-full text-sm text-foreground-soft file:mr-4 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-4 file:py-2.5 file:font-semibold file:text-white hover:file:bg-indigo-500 disabled:opacity-60"
                  />

                  {selectedFile && (
                    <div className="mt-4 rounded-lg bg-surface-muted px-4 py-3">

                      <p className="text-sm font-medium text-foreground">
                        {selectedFile.name}
                      </p>

                      <p className="mt-1 text-xs text-muted-foreground">
                        {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                      </p>

                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleUpload}
                    disabled={
                      !selectedFile ||
                      uploading
                    }
                    className="mt-4 w-full rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {uploading
                      ? "Processing PDF..."
                      : "Upload PDF"}
                  </button>

                  {uploading && (
                    <p className="mt-3 text-center text-xs text-muted-foreground">
                      Extracting text and creating embeddings. Please wait...
                    </p>
                  )}

                </div>

                {/* Document List */}
                <div className="mt-7">

                  <div className="flex items-center justify-between">

                    <h4 className="font-semibold">
                      Uploaded Materials
                    </h4>

                    <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted-foreground">
                      {subjectDocuments.length}
                    </span>

                  </div>

                  {subjectDocuments.length === 0 ? (
                    <div className="mt-4 rounded-xl border border-border bg-surface-muted/50 px-5 py-8 text-center">

                      <p className="text-sm font-medium text-foreground">
                        No PDFs uploaded yet
                      </p>

                      <p className="mt-2 text-sm text-muted-foreground">
                        Choose a lecture PDF above to add study material.
                      </p>

                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">

                      {subjectDocuments.map(
                        (document) => (
                          <div
                            key={document.id}
                            className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-muted/50 p-4"
                          >

                            <div className="min-w-0">

                              <p className="truncate font-medium text-foreground">
                                {document.filename}
                              </p>

                              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">

                                {document.total_pages !== undefined && (
                                  <span>
                                    {document.total_pages} pages
                                  </span>
                                )}

                                {document.total_chunks !== undefined && (
                                  <span>
                                    {document.total_chunks} chunks
                                  </span>
                                )}

                              </div>

                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteDocument(
                                  document.id,
                                  document.filename
                                )
                              }
                              disabled={
                                deletingId ===
                                document.id
                              }
                              className="shrink-0 rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                            >
                              {deletingId ===
                              document.id
                                ? "Deleting..."
                                : "Delete"}
                            </button>

                          </div>
                        )
                      )}

                    </div>
                  )}

                </div>

              </section>

              {/* AI Assistant */}
              <AiChatPanel
                scopeType="subject"
                scopeId={subjectId}
                contextLabel={subject?.name || "This Subject"}
                hasMaterial={subjectDocuments.length > 0}
              />

            </div>

            {/* AI Summaries */}
            <section className="mt-6 rounded-2xl border border-border bg-surface p-6">

              <div className="flex items-start justify-between gap-4">

                <div>
                  <p className="text-sm font-semibold uppercase tracking-wider text-indigo-500">
                    StudyPilot AI
                  </p>

                  <h3 className="mt-2 text-xl font-bold">
                    Lecture Summaries
                  </h3>

                  <p className="mt-2 text-sm text-muted-foreground">
                    Generate a short or detailed summary from one PDF, or from everything in this subject.
                  </p>
                </div>

              </div>

              {/* Generate Controls */}
              <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface-muted/50 p-4">

                <select
                  value={summaryScope}
                  onChange={(event) =>
                    setSummaryScope(event.target.value)
                  }
                  disabled={
                    generatingSummary ||
                    subjectDocuments.length === 0
                  }
                  className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none disabled:opacity-50"
                >
                  <option value="subject">
                    Entire subject
                  </option>

                  {subjectDocuments.map((document) => (
                    <option
                      key={document.id}
                      value={document.id}
                    >
                      {document.filename}
                    </option>
                  ))}
                </select>

                <div className="flex overflow-hidden rounded-lg border border-border">

                  <button
                    type="button"
                    onClick={() => setSummaryType("short")}
                    disabled={generatingSummary}
                    className={`px-3 py-2 text-sm font-medium transition ${
                      summaryType === "short"
                        ? "bg-indigo-600 text-white"
                        : "bg-surface text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Short
                  </button>

                  <button
                    type="button"
                    onClick={() => setSummaryType("detailed")}
                    disabled={generatingSummary}
                    className={`px-3 py-2 text-sm font-medium transition ${
                      summaryType === "detailed"
                        ? "bg-indigo-600 text-white"
                        : "bg-surface text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Detailed
                  </button>

                </div>

                <button
                  type="button"
                  onClick={handleGenerateSummary}
                  disabled={
                    generatingSummary ||
                    subjectDocuments.length === 0
                  }
                  className="ml-auto rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {generatingSummary
                    ? "Generating..."
                    : "Generate Summary"}
                </button>

              </div>

              {subjectDocuments.length === 0 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Upload a PDF first to generate summaries.
                </p>
              )}

              {generatingSummary && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Reading through the material and writing the summary. This can take a little while for larger documents...
                </p>
              )}

              {/* Summary History */}
              <div className="mt-7">

                <div className="flex items-center justify-between">

                  <h4 className="font-semibold">
                    Saved Summaries
                  </h4>

                  <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted-foreground">
                    {summaries.length}
                  </span>

                </div>

                {summaries.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-border bg-surface-muted/50 px-5 py-8 text-center">

                    <p className="text-sm font-medium text-foreground">
                      No summaries yet
                    </p>

                    <p className="mt-2 text-sm text-muted-foreground">
                      Generate your first summary above.
                    </p>

                  </div>
                ) : (
                  <div className="mt-4 space-y-3">

                    {summaries.map((summary) => {
                      const isExpanded =
                        expandedSummaryId === summary.id;

                      return (
                        <div
                          key={summary.id}
                          className="rounded-xl border border-border bg-surface-muted/50 p-4"
                        >

                          <div className="flex items-start justify-between gap-4">

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSummaryId(
                                  isExpanded ? null : summary.id
                                )
                              }
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="flex flex-wrap items-center gap-2">

                                <span className="rounded-full bg-indigo-600/10 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-indigo-500">
                                  {summary.summary_type}
                                </span>

                                <p className="truncate font-medium text-foreground">
                                  {summarySourceLabel(summary)}
                                </p>

                              </div>

                              <p className="mt-1 text-xs text-muted-foreground">
                                {formatSummaryDate(summary.created_at)}
                              </p>
                            </button>

                            <div className="flex shrink-0 items-center gap-2">

                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSummaryId(
                                    isExpanded ? null : summary.id
                                  )
                                }
                                className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground transition hover:bg-hover hover:text-foreground"
                              >
                                {isExpanded ? "Hide" : "View"}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleDeleteSummary(summary.id)
                                }
                                disabled={
                                  deletingSummaryId === summary.id
                                }
                                className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                              >
                                {deletingSummaryId === summary.id
                                  ? "Deleting..."
                                  : "Delete"}
                              </button>

                            </div>

                          </div>

                          {isExpanded && (
                            <div className="mt-4 rounded-lg bg-surface p-4">
                              <MarkdownContent content={summary.content} />
                            </div>
                          )}

                        </div>
                      );
                    })}

                  </div>
                )}

              </div>

            </section>

            {/* Exam Mode */}
            <section className="mt-6 rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-600/10 to-surface p-6">

              <div className="flex flex-wrap items-center justify-between gap-4">

                <div>
                  <p className="text-sm font-semibold uppercase tracking-wider text-indigo-500">
                    Exam Mode
                  </p>

                  <h3 className="mt-2 text-xl font-bold">
                    Full Practice Exam
                  </h3>

                  <p className="mt-2 max-w-xl text-sm text-foreground-soft">
                    Generates a 15-question exam covering the whole subject, weighted toward topics you've previously struggled with.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleStartExam}
                  disabled={
                    startingExam ||
                    subjectDocuments.length === 0
                  }
                  className="shrink-0 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {startingExam
                    ? "Preparing Exam..."
                    : "Start Exam Mode"}
                </button>

              </div>

              {subjectDocuments.length === 0 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Upload a PDF first to unlock exam mode.
                </p>
              )}

            </section>

            {/* Quizzes */}
            <section className="mt-6 rounded-2xl border border-border bg-surface p-6">

              <div className="flex items-start justify-between gap-4">

                <div>
                  <p className="text-sm font-semibold uppercase tracking-wider text-indigo-500">
                    StudyPilot AI
                  </p>

                  <h3 className="mt-2 text-xl font-bold">
                    Practice Quizzes
                  </h3>

                  <p className="mt-2 text-sm text-muted-foreground">
                    Generate MCQ and written practice questions from one PDF, or from everything in this subject.
                  </p>
                </div>

              </div>

              {/* Generate Controls */}
              <div className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface-muted/50 p-4">

                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Source
                  </label>

                  <select
                    value={quizScope}
                    onChange={(event) =>
                      setQuizScope(event.target.value)
                    }
                    disabled={
                      generatingQuiz ||
                      subjectDocuments.length === 0
                    }
                    className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none disabled:opacity-50"
                  >
                    <option value="subject">
                      Entire subject
                    </option>

                    {subjectDocuments.map((document) => (
                      <option
                        key={document.id}
                        value={document.id}
                      >
                        {document.filename}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    MCQ questions
                  </label>

                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={numMcq}
                    onChange={(event) =>
                      setNumMcq(
                        Math.max(0, Math.min(10, Number(event.target.value) || 0))
                      )
                    }
                    disabled={generatingQuiz}
                    className="w-20 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Written questions
                  </label>

                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={numWritten}
                    onChange={(event) =>
                      setNumWritten(
                        Math.max(0, Math.min(10, Number(event.target.value) || 0))
                      )
                    }
                    disabled={generatingQuiz}
                    className="w-20 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none disabled:opacity-50"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleGenerateQuiz}
                  disabled={
                    generatingQuiz ||
                    subjectDocuments.length === 0 ||
                    numMcq + numWritten < 1
                  }
                  className="ml-auto rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {generatingQuiz
                    ? "Generating..."
                    : "Generate Quiz"}
                </button>

              </div>

              {subjectDocuments.length === 0 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Upload a PDF first to generate quizzes.
                </p>
              )}

              {generatingQuiz && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Writing questions from the material. This can take a little while for larger documents...
                </p>
              )}

              {/* Quiz List */}
              <div className="mt-7">

                <div className="flex items-center justify-between">

                  <h4 className="font-semibold">
                    Your Quizzes
                  </h4>

                  <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted-foreground">
                    {quizzes.length}
                  </span>

                </div>

                {quizzes.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-border bg-surface-muted/50 px-5 py-8 text-center">

                    <p className="text-sm font-medium text-foreground">
                      No quizzes yet
                    </p>

                    <p className="mt-2 text-sm text-muted-foreground">
                      Generate your first quiz above.
                    </p>

                  </div>
                ) : (
                  <div className="mt-4 space-y-3">

                    {quizzes.map((quiz) => (
                      <div
                        key={quiz.id}
                        className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-muted/50 p-4"
                      >

                        <div className="min-w-0">

                          <p className="truncate font-medium text-foreground">
                            {quiz.title}
                          </p>

                          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">

                            <span>
                              {quiz.total_questions} questions
                            </span>

                            <span>
                              {formatSummaryDate(quiz.created_at)}
                            </span>

                            {quiz.total_attempts > 0 && (
                              <span className="rounded-full bg-indigo-600/10 px-2.5 py-0.5 font-semibold text-indigo-500">
                                Best: {quiz.best_score_percent}%
                              </span>
                            )}

                          </div>

                        </div>

                        <div className="flex shrink-0 items-center gap-2">

                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/subjects/${subjectId}/quizzes/${quiz.id}`
                              )
                            }
                            className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
                          >
                            Take Quiz
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteQuiz(quiz.id)
                            }
                            disabled={
                              deletingQuizId === quiz.id
                            }
                            className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                          >
                            {deletingQuizId === quiz.id
                              ? "Deleting..."
                              : "Delete"}
                          </button>

                        </div>

                      </div>
                    ))}

                  </div>
                )}

              </div>

            </section>

            {/* Flashcards */}
            <section className="mt-6 rounded-2xl border border-border bg-surface p-6">

              <div className="flex items-start justify-between gap-4">

                <div>
                  <p className="text-sm font-semibold uppercase tracking-wider text-indigo-500">
                    StudyPilot AI
                  </p>

                  <h3 className="mt-2 text-xl font-bold">
                    Flashcards
                  </h3>

                  <p className="mt-2 text-sm text-muted-foreground">
                    Generate Q/A flashcards from one PDF, or from everything in this subject.
                  </p>
                </div>

              </div>

              {/* Generate Controls */}
              <div className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface-muted/50 p-4">

                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Source
                  </label>

                  <select
                    value={flashcardScope}
                    onChange={(event) =>
                      setFlashcardScope(event.target.value)
                    }
                    disabled={
                      generatingFlashcards ||
                      subjectDocuments.length === 0
                    }
                    className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none disabled:opacity-50"
                  >
                    <option value="subject">
                      Entire subject
                    </option>

                    {subjectDocuments.map((document) => (
                      <option
                        key={document.id}
                        value={document.id}
                      >
                        {document.filename}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Number of cards
                  </label>

                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={numCards}
                    onChange={(event) =>
                      setNumCards(
                        Math.max(1, Math.min(25, Number(event.target.value) || 1))
                      )
                    }
                    disabled={generatingFlashcards}
                    className="w-24 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none disabled:opacity-50"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleGenerateFlashcards}
                  disabled={
                    generatingFlashcards ||
                    subjectDocuments.length === 0
                  }
                  className="ml-auto rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {generatingFlashcards
                    ? "Generating..."
                    : "Generate Flashcards"}
                </button>

              </div>

              {subjectDocuments.length === 0 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Upload a PDF first to generate flashcards.
                </p>
              )}

              {generatingFlashcards && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Writing flashcards from the material. This can take a little while for larger documents...
                </p>
              )}

              {/* Deck List */}
              <div className="mt-7">

                <div className="flex items-center justify-between">

                  <h4 className="font-semibold">
                    Your Decks
                  </h4>

                  <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted-foreground">
                    {flashcardDecks.length}
                  </span>

                </div>

                {flashcardDecks.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-border bg-surface-muted/50 px-5 py-8 text-center">

                    <p className="text-sm font-medium text-foreground">
                      No flashcard decks yet
                    </p>

                    <p className="mt-2 text-sm text-muted-foreground">
                      Generate your first deck above.
                    </p>

                  </div>
                ) : (
                  <div className="mt-4 space-y-3">

                    {flashcardDecks.map((deck) => (
                      <div
                        key={deck.id}
                        className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface-muted/50 p-4"
                      >

                        <div className="min-w-0">

                          <p className="truncate font-medium text-foreground">
                            {deck.title}
                          </p>

                          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">

                            <span>
                              {deck.total_cards} cards
                            </span>

                            <span>
                              {formatSummaryDate(deck.created_at)}
                            </span>

                            {deck.known_cards > 0 && (
                              <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-500">
                                {deck.known_cards}/{deck.total_cards} known
                              </span>
                            )}

                          </div>

                        </div>

                        <div className="flex shrink-0 items-center gap-2">

                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/subjects/${subjectId}/flashcards/${deck.id}`
                              )
                            }
                            className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
                          >
                            Study
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteFlashcardDeck(deck.id)
                            }
                            disabled={
                              deletingDeckId === deck.id
                            }
                            className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                          >
                            {deletingDeckId === deck.id
                              ? "Deleting..."
                              : "Delete"}
                          </button>

                        </div>

                      </div>
                    ))}

                  </div>
                )}

              </div>

            </section>

          </>
        )}

      </main>
    </div>
  );
}

export default SubjectWorkspace;
