import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  deleteSavedQuestion,
  getQuiz,
  getSavedQuestions,
  saveQuestion,
  submitQuizAttempt,
} from "../api/api";
import Navbar from "../components/Navbar";
import MarkdownContent from "../components/MarkdownContent";
import BookmarkButton from "../components/BookmarkButton";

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

function QuizAttempt() {
  const navigate = useNavigate();
  const { subjectId, quizId } = useParams();

  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // question text -> saved question id, so bookmarks made in an
  // earlier attempt show as already saved.
  const [savedIds, setSavedIds] = useState({});
  const [savingQuestionId, setSavingQuestionId] = useState(null);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    async function loadQuiz() {
      try {
        setError("");

        const data = await getQuiz(quizId);

        setQuiz(data.quiz);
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
  }, [quizId]);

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

  function setAnswer(questionId, value) {
    setAnswers((current) => ({
      ...current,
      [questionId]: value,
    }));
  }

  async function handleSubmit() {
    if (!quiz) {
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const payload = quiz.questions.map((question) => ({
        question_id: question.id,
        answer: answers[question.id] || "",
      }));

      const data = await submitQuizAttempt(
        quizId,
        payload
      );

      setResult(data.attempt);
    } catch (err) {
      setError(
        err.message ||
          "Could not submit quiz attempt."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function breakdownFor(questionId) {
    return result?.breakdown?.find(
      (item) => item.question_id === questionId
    );
  }

  async function handleToggleSave(question, breakdown) {
    if (savingQuestionId !== null) {
      return;
    }

    const questionText = question.question.trim();
    const existingId = savedIds[questionText];

    try {
      setSavingQuestionId(question.id);
      setSaveError("");

      if (existingId) {
        await deleteSavedQuestion(existingId);

        setSavedIds((current) => {
          const next = { ...current };
          delete next[questionText];
          return next;
        });
      } else {
        const data = await saveQuestion({
          question: questionText,
          answer: buildSavedAnswer(question, breakdown),
          sourceType: "quiz",
          subjectId,
        });

        setSavedIds((current) => ({
          ...current,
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

  return (
    <div className="min-h-screen bg-page text-foreground">
      <Navbar />

      {/* Main */}
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">

        {loading ? (
          <p className="text-foreground-soft">
            Loading quiz...
          </p>
        ) : error && !quiz ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-400">
            {error}
          </div>
        ) : (
          <>

            <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
              {quiz.is_exam ? "Exam Mode" : "Practice Quiz"}
            </p>

            <h2 className="mt-2 text-3xl font-bold">
              {quiz.title}
            </h2>

            <p className="mt-2 text-foreground-soft">
              {quiz.questions.length} questions
            </p>

            {error && (
              <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}

            {result && (
              <div className="mt-6 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-5 py-4">

                <p className="text-lg font-bold text-indigo-500">
                  {result.score_percent !== null
                    ? `Score: ${result.score_percent}% (${result.correct_count}/${result.graded_questions} correct)`
                    : "This quiz has no auto-graded questions."}
                </p>

                {result.total_questions > result.graded_questions && (
                  <p className="mt-1 text-sm text-indigo-500/80">
                    {result.total_questions - result.graded_questions} written question(s) are not auto-graded — compare your answer with the model answer below.
                  </p>
                )}

                <p className="mt-1 text-sm text-indigo-500/80">
                  Tip: save tricky questions to review them later in Saved Questions.
                </p>

              </div>
            )}

            {saveError && (
              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                {saveError}
              </div>
            )}

            <div className="mt-8 space-y-5">

              {quiz.questions.map((question, index) => {
                const breakdown = breakdownFor(question.id);

                return (
                  <div
                    key={question.id}
                    className="rounded-2xl border border-border bg-surface p-6"
                  >

                    <div className="flex items-start justify-between gap-3">

                      <div>
                        <p className="font-medium text-foreground">
                          {index + 1}. {question.question}
                        </p>

                        {question.topic && (
                          <p className="mt-1 text-xs text-indigo-500">
                            {question.topic}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">

                        {breakdown && (
                          <BookmarkButton
                            saved={!!savedIds[question.question.trim()]}
                            busy={savingQuestionId === question.id}
                            onToggle={() =>
                              handleToggleSave(question, breakdown)
                            }
                          />
                        )}

                        <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs uppercase tracking-wide text-muted-foreground">
                          {question.type}
                        </span>

                      </div>

                    </div>

                    {question.type === "mcq" ? (
                      <div className="mt-4 space-y-2">

                        {question.options.map((option) => {
                          const isSelected =
                            answers[question.id] === option;

                          const isCorrectOption =
                            breakdown &&
                            option === breakdown.correct_answer;

                          const isWrongSelection =
                            breakdown &&
                            isSelected &&
                            !breakdown.is_correct;

                          return (
                            <label
                              key={option}
                              className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-2.5 text-sm transition ${
                                result
                                  ? isCorrectOption
                                    ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-500"
                                    : isWrongSelection
                                    ? "border-red-500/50 bg-red-500/10 text-red-500"
                                    : "border-border text-muted-foreground"
                                  : isSelected
                                  ? "border-indigo-500 bg-indigo-500/10 text-foreground"
                                  : "border-border text-foreground-soft hover:border-indigo-500/40"
                              }`}
                            >
                              <input
                                type="radio"
                                name={`question-${question.id}`}
                                value={option}
                                checked={isSelected}
                                disabled={!!result}
                                onChange={() =>
                                  setAnswer(question.id, option)
                                }
                                className="accent-indigo-500"
                              />
                              {option}
                            </label>
                          );
                        })}

                      </div>
                    ) : (
                      <textarea
                        rows={3}
                        value={answers[question.id] || ""}
                        onChange={(event) =>
                          setAnswer(question.id, event.target.value)
                        }
                        disabled={!!result}
                        placeholder="Write your answer..."
                        className="mt-4 w-full resize-none rounded-xl border border-border bg-page px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-70"
                      />
                    )}

                    {breakdown && (
                      <div className="mt-4 rounded-xl bg-surface-muted p-4">

                        {question.type === "written" && (
                          <div className="text-sm">
                            <span className="font-semibold text-foreground">
                              Model answer:
                            </span>{" "}
                            <MarkdownContent
                              content={breakdown.correct_answer}
                              className="mt-1 inline"
                            />
                          </div>
                        )}

                        {breakdown.explanation && (
                          <div className="mt-2">
                            <MarkdownContent content={breakdown.explanation} />
                          </div>
                        )}

                      </div>
                    )}

                  </div>
                );
              })}

            </div>

            {!result && (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="mt-6 w-full rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Grading..." : "Submit Quiz"}
              </button>
            )}

            {result && (
              <button
                type="button"
                onClick={() =>
                  navigate(`/subjects/${subjectId}`)
                }
                className="mt-6 w-full rounded-xl border border-border px-5 py-3 font-semibold text-foreground transition hover:bg-hover"
              >
                Back to Subject
              </button>
            )}

          </>
        )}

      </main>
    </div>
  );
}

export default QuizAttempt;
