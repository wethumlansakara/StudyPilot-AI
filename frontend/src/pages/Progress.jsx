import { useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { m } from "framer-motion";
import { BookOpen, GraduationCap, Layers, LineChart, Play, Plus, RotateCcw, Target, Zap } from "lucide-react";

import { generateQuiz } from "../api/api";
import { refreshStudyData } from "../api/queries";
import ActivityGrid from "../components/charts/ActivityGrid";
import TrendChart from "../components/charts/TrendChart";
import MasteryMap from "../components/MasteryMap";
import PageBody from "../components/PageBody";
import PageHeader from "../components/PageHeader";
import WritingScene from "../components/WritingScene";
import Alert from "../components/ui/Alert";
import IconButton from "../components/ui/IconButton";
import { Loading, ProgressSkeleton } from "../components/ui/Skeletons";
import StatTiles from "../components/ui/StatTiles";
import TactileButton from "../components/ui/TactileButton";
import { formatDate, plural, scoreTone, TONE_TEXT } from "../components/ui/helpers";
import { PASS_SCORE, stageUrl } from "../lib/studyPath";
import { useStartJob } from "../lib/jobs";

const STAGGER = { show: { transition: { staggerChildren: 0.06 } } };
const RISE = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 260, damping: 28 } },
};

// Above this a topic is no longer called weak
const STRONG_TOPIC = 80;

function Progress() {
  const navigate = useNavigate();
  const study = useOutletContext();
  const { progress: data, subjects, pathBySubject, activityDates, dueCards } = study;

  // `${subject_id}:${topic}` of the topic whose practice quiz is
  // being generated; only one at a time.
  const [practicingKey, setPracticingKey] = useState(null);
  const [practiceError, setPracticeError] = useState("");
  const startJob = useStartJob();

  // Generate a 5-question MCQ drill on one weak topic and jump
  // straight into it. MCQs are auto-graded, so the result feeds
  // back into this page's weak-area accuracy.
  async function handlePracticeTopic(topic) {
    const key = `${topic.subject_id}:${topic.topic}`;

    try {
      setPracticingKey(key);
      setPracticeError("");

      const result = await startJob({
        key: `practice:${key}`,
        title: `Practice quiz: ${topic.topic}`,
        action: "Start",
        work: () => generateQuiz(topic.subject_id, null, 5, 0, null, topic.topic),
        link: (made) => `/subjects/${topic.subject_id}/quizzes/${made.quiz.id}`,
      });

      if (result) {
        navigate(`/subjects/${topic.subject_id}/quizzes/${result.quiz.id}`, { viewTransition: true });
      } else {
        setPracticingKey(null);
      }
    } catch (err) {
      setPracticeError(
        err.message ||
          "Could not create a practice quiz for this topic."
      );
      setPracticingKey(null);
    }
  }

  // The one most useful thing to do now: the weakest topic, then cards that
  // are due, then the next step of the least finished subject
  function nextAction(weakTopics) {
    const [weakest] = weakTopics;

    if (subjects.length === 0) {
      return {
        title: "Create your first subject",
        text: "Add a lecture PDF to it, and your progress will be drawn here.",
        label: "New subject",
        icon: Plus,
        onClick: () => navigate("/subjects?new=1", { viewTransition: true }),
      };
    }

    if (weakest) {
      return {
        title: `Practise ${weakest.topic}`,
        text: `Your weakest topic, at ${Math.round(weakest.accuracy_percent)}% in ${weakest.subject_name}. Five questions, about three minutes.`,
        label: "Start practice",
        icon: Zap,
        onClick: () => handlePracticeTopic(weakest),
      };
    }

    if (dueCards > 0) {
      return {
        title: `Review ${plural(dueCards, "card")}`,
        text: "They're due today, from all your decks in one go.",
        label: "Review now",
        icon: Layers,
        onClick: () => navigate("/review", { viewTransition: true }),
      };
    }

    const unfinished = subjects
      .filter((subject) => pathBySubject[subject.id].next)
      .sort((a, b) => pathBySubject[b.id].doneCount - pathBySubject[a.id].doneCount)[0];

    if (unfinished) {
      const { next } = pathBySubject[unfinished.id];

      return {
        title: next.nextTitle,
        text: `In ${unfinished.name}. ${next.nextText}`,
        label: next.cta,
        icon: Play,
        onClick: () => navigate(stageUrl(unfinished.id, next), { viewTransition: true }),
      };
    }

    return {
      title: "Every path is complete",
      text: "Sit an exam again before the real one to stay sharp.",
      label: "Choose a subject",
      icon: BookOpen,
      onClick: () => navigate("/subjects", { viewTransition: true }),
    };
  }

  function renderBody() {
    const { overview, recent_attempts: attempts } = data;
    const weakTopics = data.weak_topics.filter((topic) => Number(topic.accuracy_percent) < STRONG_TOPIC);
    const graded = attempts.filter((attempt) => attempt.score_percent !== null).reverse();
    const knownCards = Number(overview.total_known_flashcards);
    const totalCards = Number(overview.total_flashcards);
    const action = nextAction(weakTopics);
    const scoreBySubject = Object.fromEntries(
      data.subject_breakdown
        .filter((row) => row.average_score_percent !== null)
        .map((row) => [row.subject_id, Number(row.average_score_percent)])
    );

    return (
      <m.div variants={STAGGER} initial="hidden" animate="show" className="space-y-12 lg:space-y-14">
        {practiceError && <Alert onDismiss={() => setPracticeError("")}>{practiceError}</Alert>}

        {/* On a phone the action comes first; beside the map on wider screens */}
        <div className="grid grid-cols-1 items-start gap-x-14 gap-y-10 lg:grid-cols-12">
          <m.section
            variants={RISE}
            aria-label="Next action"
            className={`lit-band py-7 ${
              subjects.length > 0 ? "lg:sticky lg:top-6 lg:order-last lg:col-span-4" : "lg:col-span-12"
            }`}
          >
            <p className="font-semibold text-foreground-soft">Do this next</p>
            <h2 className="mt-2 break-words text-2xl font-bold leading-tight sm:text-3xl">{action.title}</h2>
            <p className="mt-2 text-foreground-soft">{action.text}</p>
            <TactileButton
              variant="accent"
              size="lg"
              icon={action.icon}
              onClick={action.onClick}
              loading={practicingKey !== null}
              className="mt-6 w-full sm:w-auto lg:w-full lg:px-4!"
            >
              {action.label}
            </TactileButton>
          </m.section>

          {subjects.length > 0 && (
            <m.section variants={RISE} className="min-w-0 lg:col-span-8">
              <h2 className="text-2xl font-bold">Mastery map</h2>
              <p className="mb-5 mt-1 text-foreground-soft">
                Average score per subject, weakest first.{weakTopics.length > 0 && " Tap a topic to practise it."}
              </p>
              <MasteryMap
                subjects={subjects}
                pathBySubject={pathBySubject}
                scoreBySubject={scoreBySubject}
                topics={weakTopics}
                onPractise={handlePracticeTopic}
                disabled={practicingKey !== null}
              />
            </m.section>
          )}
        </div>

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

        <div className="grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-12">
          <m.section variants={RISE} className="min-w-0 lg:col-span-7">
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

          <m.section variants={RISE} className="lg:col-span-5">
            <h2 className="mb-4 text-xl font-bold">Study days</h2>
            <ActivityGrid dates={activityDates} />
          </m.section>
        </div>

        <m.section variants={RISE} className="min-w-0">
          <h2 className="text-xl font-bold">Recent attempts</h2>

          {attempts.length === 0 ? (
            <p className="py-4 text-foreground-soft">No attempts yet.</p>
          ) : (
            <ul className="open-list mt-4">
              {attempts.map((attempt) => {
                const value = attempt.score_percent !== null ? Number(attempt.score_percent) : null;

                return (
                  <li key={attempt.id} className="open-row flex items-center gap-4 py-3.5">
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
                      onClick={() => navigate(`/subjects/${attempt.subject_id}/quizzes/${attempt.quiz_id}`, { viewTransition: true })}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </m.section>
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
        {data && !study.loading ? (
          renderBody()
        ) : study.error ? (
          <Alert onRetry={refreshStudyData}>{study.error.message || "Could not load progress."}</Alert>
        ) : (
          <Loading label="Loading your progress">
            <ProgressSkeleton />
          </Loading>
        )}
      </PageBody>

      <WritingScene
        open={practicingKey !== null}
        title="Writing your practice quiz"
        detail={`Five questions on ${practicingKey?.slice(practicingKey.indexOf(":") + 1)}.`}
      />
    </div>
  );
}

export default Progress;
