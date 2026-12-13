import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Target } from "lucide-react";

import { generateQuiz, getProgress } from "../api/api";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import StatCard from "../components/StatCard";

function accuracyColor(accuracy) {
  if (accuracy >= 70) return "bg-emerald-500";
  if (accuracy >= 40) return "bg-amber-500";
  return "bg-red-500";
}

function Progress() {
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // `${subject_id}:${topic}` of the topic whose practice quiz is
  // being generated; only one at a time.
  const [practicingKey, setPracticingKey] = useState(null);
  const [practiceError, setPracticeError] = useState("");

  useEffect(() => {
    async function loadProgress() {
      try {
        setError("");

        const result = await getProgress();

        setData(result);
      } catch (err) {
        setError(
          err.message ||
            "Could not load progress."
        );
      } finally {
        setLoading(false);
      }
    }

    loadProgress();
  }, []);

  // Generate a 5-question MCQ drill on one weak topic and jump
  // straight into it. MCQs are auto-graded, so the result feeds
  // back into this page's weak-area accuracy.
  async function handlePracticeTopic(topic) {
    const key = `${topic.subject_id}:${topic.topic}`;

    try {
      setPracticingKey(key);
      setPracticeError("");

      const result = await generateQuiz(
        topic.subject_id,
        null,
        5,
        0,
        null,
        topic.topic
      );

      navigate(
        `/subjects/${topic.subject_id}/quizzes/${result.quiz.id}`
      );
    } catch (err) {
      setPracticeError(
        err.message ||
          "Could not create a practice quiz for this topic."
      );
      setPracticingKey(null);
    }
  }

  function formatDate(value) {
    if (!value) {
      return "";
    }

    return new Date(value).toLocaleDateString();
  }

  const overview = data?.overview;

  return (
    <div className="min-h-screen bg-page text-foreground">
      <Navbar />

      {/* Main */}
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">

        {loading ? (
          <p className="text-foreground-soft">
            Loading your progress...
          </p>
        ) : error ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-400">
            {error}
          </div>
        ) : (
          <>

            <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
              Progress
            </p>

            <h2 className="mt-2 text-3xl font-bold">
              Your Study Progress
            </h2>

            <p className="mt-2 text-foreground-soft">
              Quiz performance and flashcard mastery across every subject.
            </p>

            {/* Stat Cards */}
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Average Quiz Score"
                value={
                  overview.average_score_percent !== null
                    ? `${overview.average_score_percent}%`
                    : "—"
                }
              />
              <StatCard label="Quiz Attempts" value={overview.total_quiz_attempts} />
              <StatCard label="Exams Generated" value={overview.total_exams} />
              <StatCard
                label="Flashcards Known"
                value={`${overview.total_known_flashcards}/${overview.total_flashcards}`}
              />
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-2">

              {/* Weak Topics */}
              <section className="rounded-2xl border border-border bg-surface p-6">

                <h3 className="text-xl font-bold">
                  Weak Areas
                </h3>

                <p className="mt-2 text-sm text-muted-foreground">
                  Topics with the lowest accuracy across your graded quiz answers. Practise one to drill it with a quick 5-question quiz.
                </p>

                {practiceError && (
                  <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                    {practiceError}
                  </div>
                )}

                {data.weak_topics.length === 0 ? (
                  <div className="mt-6 rounded-xl border border-border bg-surface-muted/50 px-5 py-8 text-center text-sm text-muted-foreground">
                    Take some quizzes to see your weak areas here.
                  </div>
                ) : (
                  <div className="mt-6 space-y-5">
                    {data.weak_topics.map((topic) => {
                      const key = `${topic.subject_id}:${topic.topic}`;
                      const isPracticing = practicingKey === key;

                      return (
                        <div key={key}>

                          <div className="flex items-start justify-between gap-3 text-sm">

                            <div className="min-w-0">
                              <p className="font-medium text-foreground">
                                {topic.topic}
                              </p>

                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {topic.subject_name} · {topic.accuracy_percent}% ({topic.total_correct}/{topic.total_answered})
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => handlePracticeTopic(topic)}
                              disabled={practicingKey !== null}
                              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-500 transition hover:bg-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Target size={14} />
                              {isPracticing ? "Generating..." : "Practice Topic"}
                            </button>

                          </div>

                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-muted">
                            <div
                              className={`h-full rounded-full ${accuracyColor(topic.accuracy_percent)}`}
                              style={{ width: `${topic.accuracy_percent}%` }}
                            />
                          </div>

                        </div>
                      );
                    })}
                  </div>
                )}

              </section>

              {/* Subject Breakdown */}
              <section className="rounded-2xl border border-border bg-surface p-6">

                <h3 className="text-xl font-bold">
                  Score by Subject
                </h3>

                <p className="mt-2 text-sm text-muted-foreground">
                  Average quiz score per subject, weakest first.
                </p>

                {data.subject_breakdown.length === 0 ? (
                  <div className="mt-6 rounded-xl border border-border bg-surface-muted/50 px-5 py-8 text-center text-sm text-muted-foreground">
                    No graded quizzes yet.
                  </div>
                ) : (
                  <div className="mt-6 space-y-3">
                    {data.subject_breakdown.map((subject) => (
                      <button
                        type="button"
                        key={subject.subject_id}
                        onClick={() =>
                          navigate(`/subjects/${subject.subject_id}`)
                        }
                        className="flex w-full items-center justify-between rounded-xl border border-border bg-surface-muted/50 px-4 py-3 text-left transition hover:border-indigo-500/40"
                      >
                        <div>
                          <p className="font-medium text-foreground">
                            {subject.subject_name}
                          </p>

                          <p className="text-xs text-muted-foreground">
                            {subject.quizzes_taken} quiz attempt(s)
                          </p>
                        </div>

                        <span className="text-lg font-bold text-indigo-500">
                          {subject.average_score_percent}%
                        </span>
                      </button>
                    ))}
                  </div>
                )}

              </section>

            </div>

            {/* Recent Attempts */}
            <div className="mt-10">

              <h3 className="text-xl font-bold">
                Recent Quiz Attempts
              </h3>

              {data.recent_attempts.length === 0 ? (
                <div className="mt-4 rounded-xl border border-border bg-surface-muted/50 px-5 py-8 text-center text-sm text-muted-foreground">
                  No quiz attempts yet.
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-surface">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-5 py-3 font-medium">Quiz</th>
                        <th className="px-5 py-3 font-medium">Subject</th>
                        <th className="px-5 py-3 font-medium">Score</th>
                        <th className="px-5 py-3 font-medium">Date</th>
                        <th className="px-5 py-3 font-medium"></th>
                      </tr>
                    </thead>

                    <tbody>
                      {data.recent_attempts.map((attempt) => (
                        <tr
                          key={attempt.id}
                          className="border-b border-border last:border-0"
                        >
                          <td className="px-5 py-3 font-medium text-foreground">
                            {attempt.quiz_title}
                            {attempt.is_exam && (
                              <span className="ml-2 rounded-full bg-indigo-600/10 px-2 py-0.5 text-xs font-semibold text-indigo-500">
                                EXAM
                              </span>
                            )}
                          </td>

                          <td className="px-5 py-3 text-foreground-soft">
                            {attempt.subject_name}
                          </td>

                          <td className="px-5 py-3 text-foreground-soft">
                            {attempt.score_percent !== null
                              ? `${attempt.score_percent}%`
                              : "Ungraded"}
                          </td>

                          <td className="px-5 py-3 text-foreground-soft">
                            {formatDate(attempt.created_at)}
                          </td>

                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/subjects/${attempt.subject_id}/quizzes/${attempt.quiz_id}`
                                )
                              }
                              className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground-soft transition hover:bg-hover"
                            >
                              Retake
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

            </div>

          </>
        )}

      </main>

      <Footer />
    </div>
  );
}

export default Progress;
