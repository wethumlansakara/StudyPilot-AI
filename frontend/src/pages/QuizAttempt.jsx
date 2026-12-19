import { useEffect, useReducer, useRef, useState } from "react";
import { useBlocker, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Flag,
  LogOut,
  PenLine,
  Play,
  Send,
  X,
} from "lucide-react";

import {
  deleteSavedQuestion,
  generateQuiz,
  getQuiz,
  getQuizAttempts,
  getSavedQuestions,
  markWrittenAnswer,
  saveQuestion,
  startTimedExam,
  submitQuizAttempt,
} from "../api/api";
import { cachedItem, refreshStudyData } from "../api/queries";
import Alert from "../components/ui/Alert";
import MathText from "../components/ui/MathText";
import Segmented from "../components/ui/Segmented";
import PageBody from "../components/PageBody";
import FocusHeader from "../components/shell/FocusHeader";
import MarkdownContent from "../components/MarkdownContent";
import BookmarkButton from "../components/BookmarkButton";
import ExamTimer from "../components/ExamTimer";
import QuizResult from "../components/QuizResult";
import WritingScene from "../components/WritingScene";
import TactileButton from "../components/ui/TactileButton";
import { Loading, QuizSkeleton } from "../components/ui/Skeletons";
import Kbd from "../components/ui/Kbd";
import { isTypingTarget, plural, TONE_TEXT } from "../components/ui/helpers";
import { confirmAction } from "../lib/confirm";
import { buzz } from "../lib/haptics";
import { answersSafeMessage } from "../lib/network";
import { clearQuizDraft, loadQuizDraft, saveQuizDraft } from "../lib/quizDraft";
import { PASS_SCORE } from "../lib/studyPath";
import { useExamFocus } from "../lib/useExamFocus";
import { useStartJob } from "../lib/jobs";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

// Markdown answer stored with a bookmarked quiz question, so it
// still makes sense on its own in Saved Questions.
function buildSavedAnswer(question, breakdown) {
  const parts = [];

  if (question.type === "mcq") {
    if (question.options?.length) {
      parts.push(`**Options:** ${question.options.join(" · ")}`);
    }

    parts.push(`**Correct answer:** ${breakdown.correct_answer}`);
  } else {
    parts.push(`**Model answer:** ${breakdown.correct_answer}`);
  }

  if (breakdown.explanation) {
    parts.push(`**Explanation:** ${breakdown.explanation}`);
  }

  return parts.join("\n\n");
}

// "2 questions are unanswered and 1 is flagged"
function unfinishedText(unanswered, flagged) {
  const parts = [];

  if (unanswered > 0) {
    parts.push(`${plural(unanswered, "question")} ${unanswered === 1 ? "is" : "are"} still unanswered`);
  }

  if (flagged > 0) {
    parts.push(
      `${unanswered > 0 ? flagged : plural(flagged, "question")} ${flagged === 1 ? "is" : "are"} flagged for review`
    );
  }

  return parts.join(" and ");
}

// How each kind of reviewed question looks
const STATUS = {
  correct: { label: "Correct", icon: Check, badge: "bg-emerald-700 text-white", text: TONE_TEXT.great },
  incorrect: { label: "Incorrect", icon: X, badge: "bg-rose-600 text-white", text: TONE_TEXT.low },
  written: { label: "Mark it yourself", icon: PenLine, badge: "bg-primary text-white", text: "text-brand-500" },
};

function statusOf(breakdown) {
  if (breakdown.is_correct === true) return "correct";
  if (breakdown.is_correct === false) return "incorrect";
  return "written";
}

// Multiple-choice option; the letter is the key that picks it
function OptionCard({ letter, text, selected, onSelect }) {
  return (
    <m.button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      whileTap={{ scale: 0.985 }}
      transition={{ type: "spring", stiffness: 500, damping: 28 }}
      className={`group flex w-full items-center gap-4 rounded-2xl border-2 p-3.5 text-left transition-colors sm:gap-5 sm:p-4 ${
        selected
          ? "border-brand-500 bg-brand-500/10"
          : "border-border hover:border-brand-400 hover:bg-hover"
      }`}
    >
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 font-display text-lg font-bold transition-[translate,box-shadow,background-color] duration-100 ${
          selected
            ? "translate-y-[3px] border-primary bg-primary text-white"
            : "border-border bg-surface text-foreground-soft shadow-[0_3px_0_var(--color-step-edge)] group-hover:text-foreground"
        }`}
      >
        {letter}
      </span>

      <span className="min-w-0 break-words text-lg leading-snug text-foreground">
        <MathText>{text}</MathText>
      </span>
    </m.button>
  );
}

// A written answer next to the model one, and the student's own verdict on it
function SelfMark({ value, answered, busy, onMark }) {
  return (
    <div role="group" aria-label="Mark your answer" className="mt-4 flex flex-wrap items-center gap-2.5">
      <p className="mr-1 text-[15px] font-semibold">
        {value === null ? "How did you do?" : "Your mark counts in your score."}
      </p>
      <TactileButton
        size="sm"
        variant={value === true ? "success" : "secondary"}
        icon={Check}
        aria-pressed={value === true}
        disabled={busy || !answered}
        onClick={() => onMark(value === true ? null : true)}
      >
        I got it
      </TactileButton>
      <TactileButton
        size="sm"
        variant={value === false ? "danger" : "secondary"}
        icon={X}
        aria-pressed={value === false}
        disabled={busy}
        onClick={() => onMark(value === false ? null : false)}
      >
        I missed it
      </TactileButton>
    </div>
  );
}

function QuizSession() {
  const navigate = useNavigate();
  const { subjectId, quizId } = useParams();

  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);

  const [current, setCurrent] = useState(0);
  const [slideDirection, setSlideDirection] = useState(1);
  const [confirmingSubmit, setConfirmingSubmit] = useState(false);
  const [restored, setRestored] = useState(false);
  const [flagged, setFlagged] = useState([]);

  // Timed exams: when the running one ends, as a Date.now() time. Until
  // it's started there is no deadline and the questions aren't shown.
  const [deadline, setDeadline] = useState(null);
  const [timeUp, setTimeUp] = useState(false);
  const [starting, setStarting] = useState(false);

  const [loading, setLoading] = useState(true);
  const [reloads, reload] = useReducer((count) => count + 1, 0);
  const [reviewFilter, setReviewFilter] = useState("all");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState("");

  // The best score before this one, and the topic of a drill being written
  const [previousBest, setPreviousBest] = useState(null);
  const [practising, setPractising] = useState(null);
  const [practiseError, setPractiseError] = useState("");
  const startJob = useStartJob();

  // The written question whose mark is being saved
  const [markingId, setMarkingId] = useState(null);
  const [markError, setMarkError] = useState("");

  // question text -> saved question id, so bookmarks made in an
  // earlier attempt show as already saved.
  const [savedIds, setSavedIds] = useState({});
  const [savingQuestionId, setSavingQuestionId] = useState(null);
  const [saveError, setSaveError] = useState("");

  // Show a quiz with whatever was answered before, as it was left
  function openQuiz(loaded) {
    const draft = loadQuizDraft(loaded);
    const hasAnswers = Object.keys(draft?.answers || {}).length > 0;
    const secondsLeft = loaded.seconds_remaining;

    // An exam that ran out while this page was closed is handed in if
    // anything was answered. If not, it can simply be started again.
    const running = secondsLeft > 0 || (secondsLeft === 0 && hasAnswers);

    setQuiz(loaded);
    setAnswers(draft?.answers || {});
    setFlagged(draft?.flagged || []);
    setCurrent(draft?.current || 0);
    setDeadline(running ? Date.now() + secondsLeft * 1000 : null);
    setRestored(hasAnswers);
  }

  useEffect(() => {
    async function loadQuiz() {
      try {
        setError("");

        const data = await getQuiz(quizId);

        openQuiz(data.quiz);
      } catch (err) {
        setError(
          err.message ||
            "Could not load quiz."
        );
      } finally {
        setLoading(false);
      }
    }

    loadQuiz();
  }, [quizId, reloads]);

  useEffect(() => {
    // Non-critical: if this fails the quiz still works, every
    // question just starts out unsaved.
    getSavedQuestions(subjectId)
      .then((data) => {
        const map = {};

        for (const item of data.saved_questions || []) {
          map[item.question] = item.id;
        }

        setSavedIds(map);
      })
      .catch(() => {});
  }, [subjectId]);

  // A result is only a personal best next to the ones before it. Without
  // them it's shown like any other.
  useEffect(() => {
    if (!result) {
      return undefined;
    }

    let cancelled = false;

    getQuizAttempts(quizId)
      .then((data) => {
        const earlier = data.attempts
          .filter((attempt) => attempt.id !== result.id && attempt.score_percent !== null)
          .map((attempt) => Number(attempt.score_percent));

        if (!cancelled) {
          setPreviousBest(earlier.length > 0 ? Math.max(...earlier) : null);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [result, quizId]);

  // Keep unfinished answers in this browser until they're submitted
  useEffect(() => {
    if (!quiz || result) {
      return;
    }

    if (flagged.length > 0 || Object.values(answers).some((answer) => answer.trim())) {
      saveQuizDraft(quiz.id, { answers, current, flagged, startedAt: quiz.started_at });
    } else {
      clearQuizDraft(quiz.id);
    }
  }, [quiz, result, answers, current, flagged]);

  const examRunning = deadline !== null && !timeUp && !result;

  useExamFocus(examRunning);

  // The way out is one tap from the timer, so ask. An expired session still
  // gets to the login page.
  const blocker = useBlocker(({ nextLocation }) => examRunning && nextLocation.pathname !== "/login");

  useEffect(() => {
    if (blocker.state !== "blocked") {
      return;
    }

    confirmAction({
      title: "Leave the exam?",
      text: "The clock keeps running while you're away. Your answers are kept, and you can come back until time runs out.",
      action: "Leave",
      cancel: "Keep going",
      variant: "warning",
      icon: LogOut,
    }).then((leave) => (leave ? blocker.proceed() : blocker.reset()));
  }, [blocker]);

  const isTimed = Boolean(quiz?.time_limit_minutes);
  const waitingToStart = isTimed && deadline === null && !result;
  const questions = (!waitingToStart && quiz?.questions) || [];
  const question = questions[current];

  const isAnswered = (item) => Boolean((answers[item.id] || "").trim());
  const answeredCount = questions.filter(isAnswered).length;
  const unansweredCount = questions.length - answeredCount;

  function setAnswer(questionId, value) {
    setAnswers((existing) => ({
      ...existing,
      [questionId]: value,
    }));
  }

  function chooseOption(questionId, option) {
    buzz("tick");
    setAnswer(questionId, option);
  }

  function toggleFlag(questionId) {
    setFlagged((existing) =>
      existing.includes(questionId)
        ? existing.filter((id) => id !== questionId)
        : [...existing, questionId]
    );
  }

  function goTo(index) {
    if (index < 0 || index >= questions.length || index === current) {
      return;
    }

    setSlideDirection(index > current ? 1 : -1);
    setCurrent(index);
    setConfirmingSubmit(false);
  }

  async function handleStart() {
    try {
      setStarting(true);
      setError("");

      const data = await startTimedExam(quizId);

      openQuiz(data.quiz);
    } catch (err) {
      setError(err.message || "Could not start the exam.");
    } finally {
      setStarting(false);
    }
  }

  function handleTimeUp() {
    setTimeUp(true);
    handleSubmit(true);
  }

  async function handleSubmit(force = false) {
    // The clock can run out while a submit is already on its way
    if (!quiz || submittingRef.current) {
      return;
    }

    if ((unansweredCount > 0 || flagged.length > 0) && !force) {
      setConfirmingSubmit(true);
      return;
    }

    submittingRef.current = true;

    try {
      setSubmitting(true);
      setError("");

      const payload = quiz.questions.map((item) => ({
        question_id: item.id,
        answer: answers[item.id] || "",
      }));

      const data = await submitQuizAttempt(
        quizId,
        payload
      );

      clearQuizDraft(quiz.id);
      setRestored(false);
      setResult(data.attempt);
      buzz(Number(data.attempt.score_percent) >= PASS_SCORE ? "done" : "good");
      setDeadline(null);
      refreshStudyData();
      setConfirmingSubmit(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(answersSafeMessage(err, "Could not submit quiz attempt."));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  // Five questions on one topic, like the drills on the Progress page
  async function handlePractise(topic) {
    try {
      setPractising(topic);
      setPractiseError("");

      const data = await startJob({
        key: `practice:${subjectId}:${topic}`,
        title: `Practice quiz: ${topic}`,
        action: "Start",
        work: () => generateQuiz(subjectId, null, 5, 0, null, topic),
        link: (made) => `/subjects/${subjectId}/quizzes/${made.quiz.id}`,
      });

      if (data) {
        navigate(`/subjects/${subjectId}/quizzes/${data.quiz.id}`, { viewTransition: true });
      } else {
        setPractising(null);
      }
    } catch (err) {
      setPractiseError(err.message || "Could not create a practice quiz for this topic.");
      setPractising(null);
    }
  }

  // The student's own verdict on a written answer, which counts in the score
  async function handleMark(questionId, isCorrect) {
    try {
      setMarkingId(questionId);
      setMarkError("");

      const data = await markWrittenAnswer(quizId, result.id, questionId, isCorrect);

      buzz("tick");
      setResult((existing) => ({
        ...existing,
        ...data.attempt,
        breakdown: existing.breakdown.map((item) =>
          item.question_id === questionId ? { ...item, is_correct: isCorrect } : item
        ),
      }));
      refreshStudyData();
    } catch (err) {
      setMarkError(err.message || "Could not save your mark.");
    } finally {
      setMarkingId(null);
    }
  }

  function handleRetake() {
    setResult(null);
    setPreviousBest(null);
    setPractiseError("");
    setReviewFilter("all");
    setAnswers({});
    setFlagged([]);
    setTimeUp(false);
    setCurrent(0);
    setSlideDirection(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function breakdownFor(questionId) {
    return result?.breakdown?.find(
      (item) => item.question_id === questionId
    );
  }

  async function handleToggleSave(item, breakdown) {
    if (savingQuestionId !== null) {
      return;
    }

    const questionText = item.question.trim();
    const existingId = savedIds[questionText];

    try {
      setSavingQuestionId(item.id);
      setSaveError("");

      if (existingId) {
        await deleteSavedQuestion(existingId);

        setSavedIds((existing) => {
          const next = { ...existing };
          delete next[questionText];
          return next;
        });
      } else {
        const data = await saveQuestion({
          question: questionText,
          answer: buildSavedAnswer(item, breakdown),
          sourceType: "quiz",
          subjectId,
        });

        setSavedIds((existing) => ({
          ...existing,
          [questionText]: data.saved_question.id,
        }));
      }
    } catch (err) {
      setSaveError(
        err.message ||
          "Could not update this bookmark."
      );
    } finally {
      setSavingQuestionId(null);
    }
  }

  // 1-4 / A-D pick an option, F flags, ← / → move between questions, Enter
  // goes on
  useEffect(() => {
    if (result || timeUp || !question) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      // Enter on a button or link presses that instead
      const goesOn =
        event.key === "ArrowRight" ||
        (event.key === "Enter" && !event.target.closest?.("button:not([role='radio']), a"));

      if (goesOn) {
        event.preventDefault();
        goTo(current + 1);
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goTo(current - 1);
        return;
      }

      const key = event.key.toUpperCase();

      // F is also the sixth option's letter
      if (key === "F" && !(question.options?.length > 5)) {
        event.preventDefault();
        toggleFlag(question.id);
        return;
      }

      if (question.type !== "mcq") {
        return;
      }

      const index = /^[1-9]$/.test(key)
        ? Number(key) - 1
        : LETTERS.indexOf(key);

      if (index >= 0 && index < (question.options?.length || 0)) {
        event.preventDefault();
        chooseOption(question.id, question.options[index]);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const isLast = current === questions.length - 1;

  // Graded questions with their place in the quiz, for the review
  const reviewed = result
    ? questions
        .map((item, index) => ({ item, number: index + 1, breakdown: breakdownFor(item.id) }))
        .filter((entry) => entry.breakdown)
        .map((entry) => ({ ...entry, status: statusOf(entry.breakdown) }))
    : [];
  // A written one stays under Written after it's marked, so it never vanishes
  // from under the buttons
  const inFilter = (entry, filter) =>
    filter === "all" || entry.status === filter || (filter === "written" && entry.item.type !== "mcq");
  const reviewFilters = [
    { value: "all", label: "All", count: reviewed.length },
    ...Object.entries({ incorrect: "Incorrect", correct: "Correct", written: "Written" })
      .map(([value, label]) => ({ value, label, count: reviewed.filter((entry) => inFilter(entry, value)).length }))
      .filter((option) => option.count > 0),
  ];

  // The list it was opened from knows the title before the quiz has loaded
  const title = quiz?.title || cachedItem("quizzes", quizId)?.title || "Quiz";

  return (
    <div className="workspace isolate min-h-dvh overflow-x-clip text-foreground">
      <FocusHeader
        backTo={`/subjects/${subjectId}?tab=quizzes`}
        backLabel="Back to subject"
        title={title}
        // While the clock runs, the timer puts it in the tab's title
        tabTitle={deadline !== null && !timeUp ? null : title}
        detail={quiz && `${quiz.is_exam ? "Practice exam" : "Practice quiz"}, ${plural(quiz.total_questions, "question")}`}
      />

      <PageBody width="max-w-3xl">
        {loading ? (
          <Loading label="Loading the questions">
            <QuizSkeleton />
          </Loading>
        ) : error && !quiz ? (
          <Alert
            onRetry={() => {
              setLoading(true);
              reload();
            }}
          >
            {error}
          </Alert>
        ) : waitingToStart ? (
          <m.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="py-10 text-center sm:px-10"
          >
            <Clock size={44} strokeWidth={1.6} className="mx-auto text-brand-500" />
            <h2 className="mt-4 text-3xl font-extrabold sm:text-4xl">
              {plural(quiz.total_questions, "question")}, {plural(quiz.time_limit_minutes, "minute")}
            </h2>
            <p className="mx-auto mt-3 max-w-md text-lg text-foreground-soft">
              {quiz.expires_at && "Your last sitting ran out of time with nothing answered. "}
              The clock starts when you do and keeps running if you leave. At zero, your answers are handed in for you.
            </p>

            {error && <Alert className="mt-6 text-left">{error}</Alert>}

            <div className="mt-8">
              <TactileButton size="lg" icon={Play} loading={starting} onClick={handleStart}>
                Start the clock
              </TactileButton>
            </div>
          </m.section>
        ) : questions.length === 0 ? (
          <div className="py-12 text-lg text-foreground-soft">
            This quiz has no questions.
          </div>
        ) : (
          <>

            {error && (
              <Alert onRetry={result || timeUp ? undefined : () => handleSubmit(true)} className="mb-6">{error}</Alert>
            )}

            {timeUp && !result ? (

              /* ======================= Time's up ======================= */
              <section role="status" className="py-12 text-center sm:px-10">
                <h2 className="text-3xl font-extrabold sm:text-4xl">Time's up</h2>
                <p className="mt-3 text-lg text-foreground-soft">
                  {submitting ? "Handing in your answers..." : "Your answers are safe in this browser, but not handed in yet."}
                </p>
                {!submitting && (
                  <div className="mt-8">
                    <TactileButton icon={Send} onClick={() => handleSubmit(true)}>
                      Hand in again
                    </TactileButton>
                  </div>
                )}
              </section>

            ) : !result ? (

              /* ======================= Arena ======================= */
              <>

                {deadline !== null && (
                  <ExamTimer
                    key={deadline}
                    title={quiz.title}
                    deadline={deadline}
                    totalSeconds={quiz.time_limit_minutes * 60}
                    onExpire={handleTimeUp}
                  />
                )}

                {restored && (
                  <Alert tone="success" onDismiss={() => setRestored(false)} className="mb-6">
                    Your unfinished answers are back. Carry on where you left off.
                  </Alert>
                )}

                {/* Progress + navigation */}
                <div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-display text-lg font-bold">
                      Question {current + 1} of {questions.length}
                    </span>
                    <span className="text-foreground-soft">
                      {answeredCount}/{questions.length} answered
                      {flagged.length > 0 && `, ${flagged.length} flagged`}
                    </span>
                  </div>

                  <div
                    role="progressbar"
                    aria-label="Questions answered"
                    aria-valuemin={0}
                    aria-valuemax={questions.length}
                    aria-valuenow={answeredCount}
                    className="mt-3 h-3 overflow-hidden rounded-full bg-foreground/10"
                  >
                    <m.div
                      className="h-full rounded-full bg-marker"
                      initial={false}
                      animate={{ width: `${(answeredCount / questions.length) * 100}%` }}
                      transition={{ type: "spring", stiffness: 200, damping: 24 }}
                    />
                  </div>

                  <nav aria-label="Questions" className="mt-4 flex flex-wrap gap-1.5">
                    {questions.map((item, index) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => goTo(index)}
                        aria-label={`Question ${index + 1}${isAnswered(item) ? ", answered" : ""}${flagged.includes(item.id) ? ", flagged" : ""}`}
                        aria-current={index === current ? "step" : undefined}
                        className={`relative flex h-11 min-w-11 items-center justify-center rounded-xl font-semibold tabular-nums transition-colors ${
                          index === current
                            ? "text-white"
                            : isAnswered(item)
                            ? "bg-brand-500/15 text-brand-500"
                            : "text-muted-foreground hover:bg-foreground/7"
                        }`}
                      >
                        {index === current && (
                          <m.span
                            layoutId="quiz-current-pill"
                            className="absolute inset-0 rounded-xl bg-primary"
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          />
                        )}
                        <span className="relative">{index + 1}</span>
                        {flagged.includes(item.id) && (
                          <span className="absolute -right-1 -top-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-amber-400 text-ink">
                            <Flag size={10} fill="currentColor" />
                          </span>
                        )}
                      </button>
                    ))}
                  </nav>
                </div>

                {/* Question */}
                <AnimatePresence mode="wait" custom={slideDirection} initial={false}>
                  <m.section
                    key={question.id}
                    custom={slideDirection}
                    initial={{ opacity: 0, x: slideDirection * 40 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: slideDirection * -40 }}
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    className="mt-8"
                  >
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <p className="pt-2 text-foreground-soft">
                        {question.type === "mcq" ? "Multiple choice" : "Written answer"}
                        {question.topic && `, ${question.topic}`}
                      </p>

                      <button
                        type="button"
                        aria-pressed={flagged.includes(question.id)}
                        onClick={() => toggleFlag(question.id)}
                        className={`flex h-11 shrink-0 items-center gap-2 rounded-xl px-3 font-semibold transition-colors ${
                          flagged.includes(question.id)
                            ? "bg-amber-400/20 text-amber-800 dark:text-amber-300"
                            : "text-foreground-soft hover:bg-hover hover:text-foreground"
                        }`}
                      >
                        <Flag size={16} fill={flagged.includes(question.id) ? "currentColor" : "none"} />
                        {flagged.includes(question.id) ? "Flagged" : "Flag"}
                      </button>
                    </div>

                    <h2 className="break-words text-2xl font-bold leading-snug sm:text-[1.75rem]">
                      <MathText>{question.question}</MathText>
                    </h2>

                    {question.type === "mcq" ? (
                      <div role="radiogroup" aria-label="Answer options" className="mt-7 space-y-3">
                        {question.options.map((option, index) => (
                          <OptionCard
                            key={option}
                            letter={LETTERS[index] || index + 1}
                            text={option}
                            selected={answers[question.id] === option}
                            onSelect={() => chooseOption(question.id, option)}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="mt-6">
                        <textarea
                          rows={7}
                          value={answers[question.id] || ""}
                          onChange={(event) => setAnswer(question.id, event.target.value)}
                          placeholder="Write your answer in your own words..."
                          aria-label="Your answer"
                          className="w-full resize-y rounded-2xl border-2 border-border bg-surface px-5 py-4 text-lg leading-8 text-foreground outline-none transition placeholder:text-muted-foreground focus:border-brand-400 focus:ring-4 focus:ring-brand-400/25"
                        />
                        <p className="mt-2 text-sm text-muted-foreground">
                          You'll compare yours with a model answer and mark it yourself.
                        </p>
                      </div>
                    )}
                  </m.section>
                </AnimatePresence>

                {/* Unanswered and flagged check */}
                <AnimatePresence>
                  {confirmingSubmit && (unansweredCount > 0 || flagged.length > 0) && (
                    <m.div
                      initial={{ opacity: 0, y: -8, height: 0 }}
                      animate={{ opacity: 1, y: 0, height: "auto" }}
                      exit={{ opacity: 0, y: -8, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div role="alert" className="mt-5 flex flex-col gap-4 rounded-2xl border-2 border-amber-400 bg-amber-400/12 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="font-medium">
                          {unfinishedText(unansweredCount, flagged.length)}. Submit anyway?
                        </p>
                        <div className="flex gap-3 pb-1">
                          {flagged.length > 0 ? (
                            <TactileButton
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                goTo(questions.findIndex((item) => flagged.includes(item.id)));
                                setConfirmingSubmit(false);
                              }}
                            >
                              Review flagged
                            </TactileButton>
                          ) : (
                            <TactileButton size="sm" variant="secondary" onClick={() => setConfirmingSubmit(false)}>
                              Keep going
                            </TactileButton>
                          )}
                          <TactileButton size="sm" variant="warning" loading={submitting} onClick={() => handleSubmit(true)}>
                            Submit anyway
                          </TactileButton>
                        </div>
                      </div>
                    </m.div>
                  )}
                </AnimatePresence>

                {/* Navigation */}
                <div className="mt-6 flex items-center justify-between gap-3">
                  <TactileButton
                    variant="secondary"
                    icon={ArrowLeft}
                    onClick={() => goTo(current - 1)}
                    disabled={current === 0}
                  >
                    Prev
                  </TactileButton>

                  {!isLast && (
                    <button
                      type="button"
                      onClick={() => handleSubmit(false)}
                      disabled={submitting}
                      className="h-11 px-2 font-semibold text-foreground-soft underline-offset-4 hover:text-foreground hover:underline"
                    >
                      Submit early
                    </button>
                  )}

                  {isLast ? (
                    <TactileButton
                      variant="success"
                      icon={Send}
                      loading={submitting}
                      onClick={() => handleSubmit(false)}
                    >
                      {submitting ? "Grading..." : quiz.is_exam ? "Submit exam" : "Submit quiz"}
                    </TactileButton>
                  ) : (
                    <TactileButton icon={ArrowRight} onClick={() => goTo(current + 1)}>
                      Next
                    </TactileButton>
                  )}
                </div>

                <div className="mt-6 hidden items-center justify-center gap-4 text-xs text-muted-foreground sm:flex">
                  {question.type === "mcq" && (
                    <span className="flex items-center gap-1"><Kbd>A</Kbd> to <Kbd>D</Kbd> choose</span>
                  )}
                  <span className="flex items-center gap-1"><Kbd>F</Kbd> flag</span>
                  <span className="flex items-center gap-1"><Kbd>Enter</Kbd> next</span>
                  <span className="flex items-center gap-1"><Kbd>←</Kbd><Kbd>→</Kbd> move between questions</span>
                </div>

              </>

            ) : (

              /* ==================== Score reveal & review ==================== */
              <>

                <QuizResult
                  result={result}
                  reviewed={reviewed}
                  note={
                    result.submitted_late
                      ? "Handed in after the time limit."
                      : timeUp
                      ? "Time ran out, so your answers were handed in for you."
                      : ""
                  }
                  isExam={quiz.is_exam}
                  previousBest={previousBest}
                  practising={practising !== null}
                  onPractise={handlePractise}
                  onRetake={handleRetake}
                  onBack={() => navigate(`/subjects/${subjectId}`, { viewTransition: true })}
                />

                {practiseError && <Alert className="mt-5">{practiseError}</Alert>}

                {saveError && (
                  <Alert className="mt-5">{saveError}</Alert>
                )}

                {markError && <Alert className="mt-5">{markError}</Alert>}

                <div className="mt-12 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2 className="text-2xl font-bold sm:text-3xl">Review</h2>
                    <p className="mt-1 text-foreground-soft">Save the tricky ones to revise later.</p>
                  </div>

                  {reviewFilters.length > 2 && (
                    <div className="max-w-full overflow-x-auto [scrollbar-width:none]">
                      <Segmented label="Show questions" options={reviewFilters} value={reviewFilter} onChange={setReviewFilter} className="w-max" />
                    </div>
                  )}
                </div>

                <m.ol
                  key={reviewFilter}
                  initial="hidden"
                  animate="visible"
                  variants={{ visible: { transition: { staggerChildren: 0.05 } } }}
                  className="open-list mt-6"
                >
                  {reviewed.filter((entry) => inFilter(entry, reviewFilter)).map(({ item, number, breakdown, status }) => {
                    const { label: statusLabel, icon: StatusIcon, badge, text: statusText } = STATUS[status];
                    const yourAnswer = (breakdown.your_answer ?? answers[item.id] ?? "").trim();

                    return (
                      <m.li
                        key={item.id}
                        variants={{
                          hidden: { opacity: 0, y: 20 },
                          visible: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 160, damping: 20 } },
                        }}
                        className="py-7 sm:py-8"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${badge}`}>
                              <StatusIcon size={18} strokeWidth={3} />
                            </span>
                            <span className="min-w-0 leading-tight">
                              <span className={`block font-bold ${statusText}`}>{statusLabel}</span>
                              <span className="block truncate text-sm text-muted-foreground">
                                Question {number}{item.topic && `, ${item.topic}`}
                              </span>
                            </span>
                          </div>

                          <BookmarkButton
                            saved={!!savedIds[item.question.trim()]}
                            busy={savingQuestionId === item.id}
                            onToggle={() => handleToggleSave(item, breakdown)}
                          />
                        </div>

                        <p className="mt-4 break-words font-display text-xl font-bold leading-snug text-foreground">
                          <MathText>{item.question}</MathText>
                        </p>

                        {item.type === "mcq" ? (
                          <div className="mt-4 space-y-2">
                            {item.options.map((option, optionIndex) => {
                              const isCorrectOption = option === breakdown.correct_answer;
                              const isYourWrongPick = option === yourAnswer && !breakdown.is_correct;

                              return (
                                <div
                                  key={option}
                                  className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${
                                    isCorrectOption
                                      ? "border-emerald-500/50 bg-emerald-500/12 text-foreground"
                                      : isYourWrongPick
                                      ? "border-rose-500/50 bg-rose-500/12 text-foreground"
                                      : "border-transparent text-foreground-soft"
                                  }`}
                                >
                                  <span className="w-5 font-display font-bold">
                                    {LETTERS[optionIndex]}
                                  </span>
                                  <span className="min-w-0 flex-1 break-words"><MathText>{option}</MathText></span>
                                  {isCorrectOption && (
                                    <span className={`flex shrink-0 items-center gap-1.5 text-sm font-semibold ${TONE_TEXT.great}`}>
                                      <Check size={16} strokeWidth={3} />
                                      {option === yourAnswer ? "You got it" : "Answer"}
                                    </span>
                                  )}
                                  {isYourWrongPick && (
                                    <span className={`flex shrink-0 items-center gap-1.5 text-sm font-semibold ${TONE_TEXT.low}`}>
                                      <X size={16} strokeWidth={3} />
                                      Yours
                                    </span>
                                  )}
                                </div>
                              );
                            })}

                            {!yourAnswer && (
                              <p className="px-4 text-sm text-muted-foreground">You didn't answer this one.</p>
                            )}
                          </div>
                        ) : (
                          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 [&>div]:rounded-xl [&>div]:border [&>div]:border-border [&>div]:p-4">
                            <div className="text-base">
                              <p className="text-sm font-semibold text-foreground-soft">Your answer</p>
                              <p className="mt-1.5 whitespace-pre-wrap text-foreground">
                                {yourAnswer || <span className="text-muted-foreground">No answer given</span>}
                              </p>
                            </div>
                            <div className="text-base">
                              <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-400">Model answer</p>
                              <MarkdownContent content={breakdown.correct_answer} className="mt-1.5" />
                            </div>
                          </div>
                        )}

                        {item.type !== "mcq" && (
                          <SelfMark
                            value={breakdown.is_correct}
                            answered={Boolean(yourAnswer)}
                            busy={markingId !== null}
                            onMark={(isCorrect) => handleMark(item.id, isCorrect)}
                          />
                        )}

                        {breakdown.explanation && (
                          <div className="mt-5 rounded-xl bg-foreground/5 p-4">
                            <p className="mb-1 font-semibold">Why</p>
                            <MarkdownContent content={breakdown.explanation} />
                          </div>
                        )}
                      </m.li>
                    );
                  })}
                </m.ol>

              </>
            )}

          </>
        )}

      </PageBody>

      <WritingScene
        open={practising !== null}
        title="Writing your practice quiz"
        detail={`Five questions on ${practising}.`}
      />

    </div>
  );
}

// One quiz can lead straight to another, which starts from a clean slate
function QuizAttempt() {
  const { quizId } = useParams();

  return <QuizSession key={quizId} />;
}

export default QuizAttempt;
