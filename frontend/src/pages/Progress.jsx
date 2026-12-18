import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { m } from "framer-motion";
import { GraduationCap, Layers, LineChart, RotateCcw, Target, Trophy, Zap } from "lucide-react";

import { generateQuiz, getProgress } from "../api/api";
import ActivityGrid from "../components/charts/ActivityGrid";
import BarRows from "../components/charts/BarRows";
import TrendChart from "../components/charts/TrendChart";
import PageBody from "../components/PageBody";
import PageHeader from "../components/PageHeader";
import EmptyState from "../components/EmptyState";
import Alert from "../components/ui/Alert";
import IconButton from "../components/ui/IconButton";
import Meter from "../components/ui/Meter";
import StatTiles from "../components/ui/StatTiles";
import TactileButton from "../components/ui/TactileButton";
import { formatDate, plural, scoreTone, TONE_BAR, TONE_TEXT } from "../components/ui/helpers";
import { PASS_SCORE } from "../lib/studyPath";

const STAGGER = { show: { transition: { staggerChildren: 0.06 } } };
const RISE = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 260, damping: 28 } },
};

const PANEL = "panel p-5 sm:p-7";

function severity(accuracy) {
  if (accuracy < 40) return "Start here";
  if (accuracy < 70) return "Needs work";
  // With only a few topics, strong ones can still appear in the list
  return "Almost there";
}

function Progress() {
  const navigate = useNavigate();
  const { activityDates } = useOutletContext();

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

  function renderBody() {
    const { overview, recent_attempts: attempts, subject_breakdown: subjects } = data;
    const weakTopics = data.weak_topics.filter((topic) => Number(topic.accuracy_percent) < 80);
    const graded = attempts.filter((attempt) => attempt.score_percent !== null).reverse();
    const knownCards = Number(overview.total_known_flashcards);
    const totalCards = Number(overview.total_flashcards);

    return (
      <m.div variants={STAGGER} initial="hidden" animate="show" className="space-y-5">
        <m.div variants={RISE}>
          <StatTiles
            items={[
              {
                label: "Average score",
                icon: Target,
                value: overview.average_score_percent === null ? null : Number(overview.average_score_percent),
                suffix: "%",
                caption: "Across graded quizzes",
              },
              { label: "Quiz attempts", icon: RotateCcw, value: Number(overview.total_quiz_attempts), caption: `On ${overview.total_quizzes} quizzes` },
              { label: "Exams", icon: GraduationCap, value: Number(overview.total_exams), caption: "Created so far" },
              {
                label: "Cards known",
                icon: Layers,
                value: knownCards,
                caption: totalCards ? `Of ${totalCards.toLocaleString()} flashcards` : "No flashcards yet",
              },
            ]}
          />
        </m.div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <m.section variants={RISE} className={`${PANEL} min-w-0 lg:col-span-7`}>
            <h2 className="mb-4 text-xl font-bold">Your last {graded.length > 1 ? `${graded.length} scores` : "score"}</h2>
            {graded.length > 0 ? (
              <TrendChart
                label="Quiz scores over time"
                target={PASS_SCORE}
                targetLabel={`Pass ${PASS_SCORE}`}
                points={graded.map((attempt) => ({
                  key: attempt.id,
                  value: Number(attempt.score_percent),
                  title: attempt.quiz_title,
                  detail: formatDate(attempt.created_at, true),
                }))}
              />
            ) : (
              <p className="flex items-center gap-4 py-10 text-foreground-soft">
                <LineChart size={36} strokeWidth={1.6} className="shrink-0 text-brand-500" />
                Take a quiz and your scores will be drawn here.
              </p>
            )}
          </m.section>

          <m.section variants={RISE} className={`${PANEL} lg:col-span-5`}>
            <h2 className="mb-4 text-xl font-bold">Study days</h2>
            <ActivityGrid dates={activityDates} />
          </m.section>
        </div>

        <m.section variants={RISE} className="pt-5">
          <h2 className="text-2xl font-bold">Work on these next</h2>
          <p className="mt-1 text-foreground-soft">Your lowest-scoring topics. Each drill is five questions.</p>

          {practiceError && <Alert className="mt-4">{practiceError}</Alert>}

          {weakTopics.length === 0 ? (
            <div className="mt-5">
              <EmptyState
                icon={Trophy}
                title={attempts.length > 0 ? "No weak topics right now" : "No weak topics yet"}
                description={
                  attempts.length > 0
                    ? "Every topic you've been tested on is at 80% or better."
                    : "Take a quiz and the topics worth drilling will appear here."
                }
                actionLabel="Go to subjects"
                onAction={() => navigate("/subjects")}
              />
            </div>
          ) : (
            <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {weakTopics.map((topic) => {
                const key = `${topic.subject_id}:${topic.topic}`;
                const isPracticing = practicingKey === key;
                const accuracy = Number(topic.accuracy_percent);
                const tone = scoreTone(accuracy);

                return (
                  <li key={key} className="panel flex flex-col p-5">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className={`font-display text-4xl font-bold tabular-nums ${TONE_TEXT[tone]}`}>{Math.round(accuracy)}%</p>
                      <p className={`font-semibold ${TONE_TEXT[tone]}`}>{severity(accuracy)}</p>
                    </div>
                    <Meter value={accuracy} tone={TONE_BAR[tone]} className="mt-3" />

                    <h3 className="mt-4 break-words text-lg font-bold leading-snug">{topic.topic}</h3>
                    <p className="mb-5 mt-1 text-[15px] text-foreground-soft">
                      {topic.total_correct} of {topic.total_answered} correct
                      {topic.subject_name ? ` in ${topic.subject_name}` : ""}
                    </p>

                    <TactileButton
                      icon={Zap}
                      size="sm"
                      fullWidth
                      loading={isPracticing}
                      disabled={practicingKey !== null}
                      onClick={() => handlePracticeTopic(topic)}
                      className="mt-auto"
                    >
                      {isPracticing ? "Writing questions..." : "Practice topic"}
                    </TactileButton>
                  </li>
                );
              })}
            </ul>
          )}
        </m.section>

        <div className="grid grid-cols-1 items-start gap-5 pt-5 lg:grid-cols-2">
          <m.section variants={RISE} className={`${PANEL} min-w-0`}>
            <h2 className="text-xl font-bold">Mastery by subject</h2>
            <p className="mb-4 mt-1 text-foreground-soft">
              Average quiz score, weakest first. The line marks the {PASS_SCORE}% pass score.
            </p>

            {subjects.length === 0 ? (
              <p className="py-4 text-foreground-soft">No graded quizzes yet.</p>
            ) : (
              <BarRows
                label="Average quiz score by subject"
                max={100}
                target={PASS_SCORE}
                rows={subjects.map((subject) => {
                  const value = Number(subject.average_score_percent);

                  return {
                    key: subject.subject_id,
                    label: subject.subject_name,
                    detail: plural(subject.quizzes_taken, "attempt"),
                    value,
                    display: `${Math.round(value)}%`,
                    to: `/subjects/${subject.subject_id}`,
                    bar: TONE_BAR[scoreTone(value)],
                  };
                })}
              />
            )}
          </m.section>

          <m.section variants={RISE} className={`${PANEL} min-w-0`}>
            <h2 className="text-xl font-bold">Recent attempts</h2>

            {attempts.length === 0 ? (
              <p className="py-4 text-foreground-soft">No attempts yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {attempts.map((attempt) => {
                  const value = attempt.score_percent !== null ? Number(attempt.score_percent) : null;

                  return (
                    <li key={attempt.id} className="flex items-center gap-4 py-3">
                      <span className={`w-14 shrink-0 font-display text-xl font-bold tabular-nums ${TONE_TEXT[scoreTone(value)]}`}>
                        {value !== null ? `${Math.round(value)}%` : "—"}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{attempt.quiz_title}</p>
                        <p className="truncate text-sm text-muted-foreground">
                          {attempt.is_exam ? "Exam in " : ""}
                          {attempt.subject_name}, {formatDate(attempt.created_at, true)}
                          {value === null && ", not graded"}
                        </p>
                      </div>

                      <IconButton
                        icon={RotateCcw}
                        label={`Retake ${attempt.quiz_title}`}
                        onClick={() => navigate(`/subjects/${attempt.subject_id}/quizzes/${attempt.quiz_id}`)}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </m.section>
        </div>
      </m.div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Progress"
        description="How your quizzes and flashcards are going, across every subject."
      />

      <PageBody>
        {loading ? (
          <div className="space-y-5" aria-busy="true">
            <div className="skeleton h-32" />
            <div className="skeleton h-80" />
          </div>
        ) : error ? (
          <Alert>{error}</Alert>
        ) : (
          renderBody()
        )}
      </PageBody>
    </div>
  );
}

export default Progress;
