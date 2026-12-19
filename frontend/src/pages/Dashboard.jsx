import { useMemo, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { m, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Bookmark,
  Bot,
  Check,
  FileText,
  FileUp,
  GraduationCap,
  Layers,
  Play,
  Plus,
  Target,
  Zap,
} from "lucide-react";

import { generateQuiz, startExam } from "../api/api";
import { refreshStudyData } from "../api/queries";
import MasteryOrb3D from "../components/dashboard/MasteryOrb3D";
import MiniHeader from "../components/dashboard/MiniHeader";
import { useHeroScroll } from "../components/dashboard/useHeroScroll";
import LearningPath from "../components/LearningPath";
import WritingScene from "../components/WritingScene";
import ScoreRing from "../components/ui/ScoreRing";
import Alert from "../components/ui/Alert";
import PathBar from "../components/ui/PathBar";
import { DashboardSkeleton, Loading } from "../components/ui/Skeletons";
import TactileButton from "../components/ui/TactileButton";
import { plural, scoreTone, subjectStyle, TONE_TEXT } from "../components/ui/helpers";
import { currentWeek } from "../lib/activity";
import { useIsWriting, useStartJob } from "../lib/jobs";
import { buildStudyPath, stageUrl } from "../lib/studyPath";
import { useMagnet } from "../lib/useMagnet";
import { usePageTitle } from "../lib/usePageTitle";
import "../components/dashboard/dashboard.css";

// Sections settle in one after another, and so do the rows inside them
const STAGGER = { show: { transition: { staggerChildren: 0.07 } } };
const RISE = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 240, damping: 26 } },
};

// Further down, they come up from a little deeper as you reach them
const LIFT = {
  hidden: { opacity: 0, y: 30, scale: 0.97 },
  show: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 220, damping: 27 } },
};
const ON_REACHED = { initial: "hidden", whileInView: "show", viewport: { once: true, amount: 0.2 } };

// Makes the whole row a link or button
const STRETCHED = "after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-brand-400";
const DECK_SIZE = 6;

const EMPTY_STAGES = buildStudyPath({}).stages.map((stage) => ({ ...stage, detail: "" }));

function greeting() {
  const hour = new Date().getHours();

  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
}

// Before there is anything to study: the path itself, waiting
function FirstRun({ onStart }) {
  return (
    <section>
      <h2 className="text-2xl font-bold sm:text-3xl">Every subject follows the same five steps</h2>
      <p className="mt-2 max-w-xl text-foreground-soft sm:text-lg">
        Create a subject for one of your modules and add a lecture PDF. StudyPilot builds the rest from it.
      </p>
      <div className="mt-10">
        <LearningPath stages={EMPTY_STAGES} currentKey="lectures" onSelect={onStart} />
      </div>
      <TactileButton size="lg" icon={ArrowRight} onClick={onStart} className="mt-8">
        Create your first subject
      </TactileButton>
    </section>
  );
}

function dayStyle(day) {
  if (day.active) return "bg-primary text-white";
  if (day.isToday) return "border-3 border-marker";
  if (day.isFuture) return "border-2 border-dashed border-step";
  return "bg-step";
}

function dayStatus(day) {
  if (day.active) return "studied";
  if (day.isToday) return "nothing yet today";
  return day.isFuture ? "upcoming" : "no study";
}

// "3 cards, 1 quiz", or nothing when today hasn't started
function todayText(today) {
  return [
    [today?.flashcard_review, "card review"],
    [today?.ai_question, "question"],
    [today?.quiz_attempt, "quiz attempt"],
    [today?.pdf_upload, "PDF"],
  ]
    .filter(([count]) => count > 0)
    .map(([count, word]) => plural(count, word))
    .join(", ");
}

function WeekStrip({ week, today }) {
  return (
    <section>
      <h2 className="text-xl font-bold">This week</h2>

      <ol className="mt-5 grid grid-cols-7 gap-1.5">
        {week.map((day) => (
          <li key={day.key} className="flex flex-col items-center gap-2">
            <span className={`flex aspect-square w-full max-w-11 items-center justify-center rounded-full ${dayStyle(day)}`}>
              {day.active && <Check size={18} strokeWidth={3.5} />}
            </span>
            <span aria-hidden="true" className={`text-sm ${day.isToday ? "font-bold" : "text-muted-foreground"}`}>{day.initial}</span>
            <span className="sr-only">{day.name}: {dayStatus(day)}</span>
          </li>
        ))}
      </ol>

      <p className="mt-5 text-foreground-soft">
        {todayText(today) ? `Today: ${todayText(today)}` : "Review a card or ask a question to count today."}
      </p>
    </section>
  );
}

function TaskRow({ task, disabled }) {
  const Icon = task.icon;

  return (
    <li className="border-b border-hairline last:border-b-0">
      <button
        type="button"
        onClick={task.onClick}
        disabled={disabled}
        className="group flex w-full items-center gap-4 py-4 text-left disabled:opacity-60"
      >
        <span className="lit-icon" style={{ "--accent": task.accent }}>
          <Icon size={24} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold">{task.title}</span>
          <span className="line-clamp-2 leading-snug text-foreground-soft">{task.text}</span>
        </span>
        <ArrowRight size={20} className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-brand-500" />
      </button>
    </li>
  );
}

// One place on the rail. What's in it drifts after the mouse.
function RailAction({ action }) {
  const { icon: Icon, title, text, accent, to, onClick, disabled } = action;
  const magnet = useMagnet(0.07);

  return (
    <m.li variants={LIFT} className="group" onPointerMove={magnet.onPointerMove} onPointerLeave={magnet.onPointerLeave}>
      <m.div style={magnet.style} className="flex h-full flex-col gap-2 px-4 py-5 sm:flex-row sm:items-center sm:gap-3.5 lg:py-6">
        <span className="lit-icon max-sm:-ml-2" style={{ "--accent": accent }}>
          <Icon size={25} strokeWidth={1.9} />
        </span>
        <span className="min-w-0">
          <h3 className="font-display text-lg font-bold leading-tight">
            {to ? (
              <Link to={to} viewTransition className={STRETCHED}>{title}</Link>
            ) : (
              <button type="button" onClick={onClick} disabled={disabled} className={`text-left disabled:cursor-progress ${STRETCHED}`}>
                {title}
              </button>
            )}
          </h3>
          <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-foreground-soft">{text}</span>
        </span>
      </m.div>
    </m.li>
  );
}

function SubjectRow({ subject, path, score, counts }) {
  return (
    <m.li variants={LIFT} style={subjectStyle(subject.id)} className="open-row group flex items-center gap-4 py-4 sm:gap-5 sm:py-5">
      <ScoreRing id={`subject:${subject.id}`} value={score} size={60} stroke={9} label="Average quiz score" />

      <div className="grid min-w-0 flex-1 grid-cols-1 items-center gap-x-8 gap-y-2.5 md:grid-cols-[minmax(0,1fr)_auto_10rem]">
        <div className="min-w-0">
          <h3 className="line-clamp-2 font-display text-xl font-bold leading-snug">
            <Link to={`/subjects/${subject.id}`} viewTransition className={`break-words ${STRETCHED}`}>{subject.name}</Link>
          </h3>
          <p className="line-clamp-1 text-foreground-soft">
            {path.next ? `Next: ${path.next.nextTitle.toLowerCase()}` : "Path complete"}
          </p>
        </div>
        <p className="text-sm tabular-nums text-foreground-soft max-md:hidden">{counts}</p>
        <PathBar path={path} />
      </div>

      <ArrowRight
        size={20}
        aria-hidden="true"
        className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-foreground"
      />
    </m.li>
  );
}

function Dashboard() {
  usePageTitle("Home");

  const navigate = useNavigate();
  const study = useOutletContext();
  const hero = useHeroScroll();
  const reached = useReducedMotion() ? { initial: false } : ON_REACHED;
  const { user, subjects, documents, quizzes, decks, attempts, progress, pathBySubject } = study;

  const startJob = useStartJob();
  const isWriting = useIsWriting();
  const [buildingDrill, setBuildingDrill] = useState(false);
  const [startingExam, setStartingExam] = useState(false);
  const [actionError, setActionError] = useState("");
  const busy = buildingDrill || startingExam;

  const subjectById = useMemo(
    () => Object.fromEntries(subjects.map((subject) => [subject.id, subject])),
    [subjects]
  );

  // Carry on with the subject touched most recently that still has
  // something left to do.
  const focusSubject = useMemo(() => {
    const recent = [...attempts, ...documents, ...decks]
      .filter((item) => subjectById[item.subject_id])
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map((item) => subjectById[item.subject_id]);

    const ordered = [...new Set([...recent, ...subjects])];

    return ordered.find((subject) => pathBySubject[subject.id]?.next) || ordered[0] || null;
  }, [attempts, documents, decks, subjects, subjectById, pathBySubject]);

  // The subject in focus leads the deck
  const deck = [focusSubject, ...subjects.filter((subject) => subject !== focusSubject)].filter(Boolean).slice(0, DECK_SIZE);

  const focusPath = focusSubject ? pathBySubject[focusSubject.id] : null;
  const weakest = progress?.weak_topics?.[0] || null;

  // The deck with the most cards waiting today
  const dueDeck = decks
    .filter((deck) => subjectById[deck.subject_id] && Number(deck.due_cards) > 0)
    .sort((a, b) => Number(b.due_cards) - Number(a.due_cards))[0];
  const untakenQuiz = quizzes.find((quiz) => subjectById[quiz.subject_id] && Number(quiz.total_attempts) === 0);

  async function startDrill() {
    try {
      setBuildingDrill(true);
      setActionError("");

      const { subject_id: subjectId, topic } = weakest;

      const result = await startJob({
        key: `practice:${subjectId}:${topic}`,
        title: `Practice quiz: ${topic}`,
        action: "Start",
        work: () => generateQuiz(subjectId, null, 5, 0, null, topic),
        link: (made) => `/subjects/${subjectId}/quizzes/${made.quiz.id}`,
      });

      if (result) {
        navigate(`/subjects/${subjectId}/quizzes/${result.quiz.id}`, { viewTransition: true });
      } else {
        setBuildingDrill(false);
      }
    } catch (err) {
      setActionError(err.message || "Could not build the drill. Try again.");
      setBuildingDrill(false);
    }
  }

  // Exams are written from a subject's lectures, so it needs at least one
  const hasLecture = (subject) => documents.some((doc) => doc.subject_id === subject.id);
  const examSubject = focusSubject && hasLecture(focusSubject) ? focusSubject : subjects.find(hasLecture);

  async function launchExam() {
    try {
      setStartingExam(true);
      setActionError("");

      const { id: subjectId, name } = examSubject;

      const result = await startJob({
        key: `exam:${subjectId}`,
        title: `Practice exam: ${name}`,
        action: "Start",
        work: () => startExam(subjectId, 15, 30),
        link: (made) => `/subjects/${subjectId}/quizzes/${made.quiz.id}`,
      });

      if (result) {
        navigate(`/subjects/${subjectId}/quizzes/${result.quiz.id}`, { viewTransition: true });
      } else {
        setStartingExam(false);
      }
    } catch (err) {
      setActionError(err.message || "Could not generate exam.");
      setStartingExam(false);
    }
  }

  // Also after leaving the page and coming back
  const drilling = buildingDrill || isWriting(`practice:${weakest?.subject_id}:${weakest?.topic}`);
  const examComing = startingExam || isWriting(`exam:${examSubject?.id}`);

  // Short things worth doing today, taken from what's unfinished
  const tasks = [];

  if (weakest && Number(weakest.accuracy_percent) < 100) {
    tasks.push({
      key: "drill",
      accent: "#e11d48",
      icon: Target,
      title: drilling ? "Writing your questions..." : `Drill ${weakest.topic}`,
      text: `Five questions on your weakest topic, now at ${Math.round(weakest.accuracy_percent)}%`,
      onClick: startDrill,
    });
  }

  if (dueDeck) {
    const elsewhere = study.dueCards - Number(dueDeck.due_cards);

    tasks.push({
      key: "deck",
      accent: "#7c3aed",
      icon: Layers,
      title: `Review ${plural(study.dueCards, "card")} due today`,
      text: elsewhere > 0 ? "From all your decks, in one go" : dueDeck.title,
      onClick: () => navigate("/review", { viewTransition: true }),
    });
  }

  if (untakenQuiz) {
    tasks.push({
      key: "quiz",
      accent: "#2257f0",
      icon: untakenQuiz.is_exam ? GraduationCap : Target,
      title: `Take ${untakenQuiz.title}`,
      text: `${subjectById[untakenQuiz.subject_id].name}, not attempted yet`,
      onClick: () => navigate(`/subjects/${untakenQuiz.subject_id}/quizzes/${untakenQuiz.id}`, { viewTransition: true }),
    });
  }

  const recentActivity = useMemo(
    () =>
      [
        ...attempts.map((attempt) => ({
          key: `attempt-${attempt.id}`,
          icon: attempt.is_exam ? GraduationCap : Target,
          date: attempt.created_at,
          label: attempt.quiz_title,
          result: attempt.score_percent !== null ? Math.round(attempt.score_percent) : null,
          to: `/subjects/${attempt.subject_id}/quizzes/${attempt.quiz_id}`,
        })),
        ...documents.map((doc) => ({
          key: `doc-${doc.id}`,
          icon: FileText,
          date: doc.created_at,
          label: doc.filename,
          result: null,
          to: doc.subject_id ? `/subjects/${doc.subject_id}?tab=documents` : "/materials",
        })),
      ]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 5),
    [attempts, documents]
  );

  const week = useMemo(() => currentWeek(study.activityDates), [study.activityDates]);
  const daysStudied = week.filter((day) => day.active).length;

  const overview = progress?.overview;
  const mastery =
    overview?.average_score_percent !== null && overview?.average_score_percent !== undefined
      ? Number(overview.average_score_percent)
      : null;
  const scoreBySubject = Object.fromEntries(
    (progress?.subject_breakdown || [])
      .filter((row) => row.average_score_percent !== null)
      .map((row) => [row.subject_id, Number(row.average_score_percent)])
  );

  const firstName = user?.name?.trim().split(/\s+/)[0];
  const ready = !study.loading && !study.error;
  const next = focusPath?.next;

  function continueStudying() {
    const { stages } = focusPath;

    navigate(stageUrl(focusSubject.id, next || stages[stages.length - 1]), { viewTransition: true });
  }

  // The most useful short task, or the quizzes when nothing is waiting
  function quickPractice() {
    if (tasks.length > 0) {
      tasks[0].onClick();
    } else {
      navigate(`/subjects/${focusSubject.id}?tab=quizzes`, { viewTransition: true });
    }
  }

  function countsFor(subject) {
    const count = (items) => items.filter((item) => item.subject_id === subject.id).length;

    return [
      plural(count(documents), "PDF"),
      `${count(quizzes)} ${count(quizzes) === 1 ? "quiz" : "quizzes"}`,
      plural(count(decks), "deck"),
    ].join(" · ");
  }

  const actions = [
    { title: "Upload PDF", text: "Turn a lecture into study material", icon: FileUp, accent: "#2563eb", to: "/materials" },
    { title: "AI tutor", text: "Ask anything about your lectures", icon: Bot, accent: "#0891b2", to: "/ai-assistant" },
    examSubject
      ? {
          title: examComing ? "Writing your exam..." : "Exam mode",
          text: `15 questions in 30 minutes on ${examSubject.name}`,
          icon: GraduationCap,
          accent: "#7c3aed",
          onClick: launchExam,
          disabled: busy,
        }
      : { title: "Exam mode", text: "Add a lecture PDF to unlock it", icon: GraduationCap, accent: "#7c3aed", to: "/materials" },
    { title: "Saved", text: "Questions you bookmarked", icon: Bookmark, accent: "#d97706", to: "/saved-questions" },
  ];

  // Short enough to sit on one line of a phone
  const stats = [
    { value: study.streak, label: "day streak" },
    { value: `${daysStudied}/7`, label: "this week", spoken: `${daysStudied} of 7 days studied this week` },
    { value: study.dueCards, label: "cards due" },
    { value: Number(overview?.total_quiz_attempts) || 0, label: "quizzes taken" },
  ];

  function renderHero() {
    return (
      <m.section
        ref={hero.ref}
        variants={RISE}
        className="grid grid-cols-[minmax(0,1fr)_9rem] gap-x-3 sm:grid-cols-[minmax(0,1fr)_15rem] lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-x-12 lg:py-6"
      >
        <m.h1 style={hero.greeting} className="origin-left self-center text-balance break-words text-3xl font-extrabold leading-[1.05] sm:text-5xl lg:row-start-1 lg:self-end lg:text-6xl">
          {greeting()}{firstName ? `, ${firstName}` : ""}
        </m.h1>

        <m.div style={hero.orbits} className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
          <MasteryOrb3D percent={mastery} className="w-full" />
        </m.div>

        <div className="col-span-2 lg:col-span-1 lg:col-start-1 lg:row-start-2">
          {ready && (
            <>
              <p className="mt-4 max-w-xl text-foreground-soft sm:text-lg">
                {!focusSubject ? (
                  "Create a subject, add a lecture PDF, and your study plan starts here."
                ) : next ? (
                  <>
                    Next in <strong className="font-semibold text-foreground">{focusSubject.name}</strong>: {next.nextTitle.toLowerCase()}. {next.nextText}
                  </>
                ) : (
                  <>
                    You've finished <strong className="font-semibold text-foreground">{focusSubject.name}</strong>. Sit the exam again before the real one to stay sharp.
                  </>
                )}
              </p>

              <ul className="stat-line mt-6 max-w-2xl sm:mt-7">
                {stats.map(({ value, label, spoken }) => (
                  <li key={label}>
                    {spoken && <span className="sr-only">{spoken}</span>}
                    <span aria-hidden={spoken ? true : undefined} className="font-display text-xl font-bold leading-tight tabular-nums sm:text-2xl">
                      {value}
                    </span>
                    <span aria-hidden={spoken ? true : undefined} className="text-xs text-foreground-soft sm:text-sm">{label}</span>
                  </li>
                ))}
              </ul>

              <div className={`mt-6 grid gap-3 sm:mt-8 sm:flex sm:flex-wrap sm:gap-4 ${focusSubject ? "grid-cols-2" : ""}`}>
                {focusSubject ? (
                  <>
                    <TactileButton size="lg" icon={Play} onClick={continueStudying} disabled={busy} className="whitespace-nowrap max-sm:px-3!">
                      Continue<span className="max-sm:hidden"> studying</span>
                    </TactileButton>
                    <TactileButton
                      size="lg"
                      variant="accent"
                      icon={Zap}
                      onClick={quickPractice}
                      loading={drilling}
                      disabled={startingExam}
                      className="whitespace-nowrap max-sm:px-3!"
                    >
                      {drilling ? (
                        "Writing..."
                      ) : (
                        <>
                          <span className="max-sm:hidden">Quick </span>
                          <span className="max-sm:inline-block max-sm:first-letter:uppercase">practice</span>
                        </>
                      )}
                    </TactileButton>
                  </>
                ) : (
                  <TactileButton size="lg" icon={Plus} onClick={() => navigate("/subjects?new=1", { viewTransition: true })}>
                    Create your first subject
                  </TactileButton>
                )}
              </div>

              {actionError && (
                <p role="alert" className="mt-5 rounded-xl border border-rose-500/40 bg-rose-500/12 px-4 py-3 text-sm font-medium text-rose-700 dark:text-rose-300">
                  {actionError}
                </p>
              )}
            </>
          )}
        </div>
      </m.section>
    );
  }

  function renderBody() {
    if (study.error) {
      return (
        <Alert onRetry={refreshStudyData}>{study.error.message || "Could not load your study data."}</Alert>
      );
    }

    if (study.loading) {
      return (
        <Loading label="Loading your study plan">
          <DashboardSkeleton />
        </Loading>
      );
    }

    return (
      <div className="space-y-12 lg:space-y-16">
        <m.ul {...reached} variants={STAGGER} aria-label="Quick actions" className="action-rail">
          {actions.map((action) => (
            <RailAction key={action.accent} action={action} />
          ))}
        </m.ul>

        {subjects.length === 0 ? (
          <m.div {...reached} variants={LIFT}>
            <FirstRun onStart={() => navigate("/subjects?new=1", { viewTransition: true })} />
          </m.div>
        ) : (
          <>
            <m.section {...reached} variants={STAGGER}>
              <m.div variants={LIFT} className="flex items-baseline justify-between gap-4">
                <h2 className="text-2xl font-bold">Your subjects</h2>
                <Link to="/subjects" viewTransition className="-my-2.5 py-2.5 font-semibold text-brand-500 underline-offset-4 hover:underline">
                  {subjects.length > DECK_SIZE ? `See all ${subjects.length}` : "Manage"}
                </Link>
              </m.div>
              <ul className="open-list mt-5">
                {deck.map((subject) => (
                  <SubjectRow
                    key={subject.id}
                    subject={subject}
                    path={pathBySubject[subject.id]}
                    score={scoreBySubject[subject.id] ?? null}
                    counts={countsFor(subject)}
                  />
                ))}
              </ul>
            </m.section>

            <m.section {...reached} variants={LIFT}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="min-w-0 truncate text-xl font-bold">
                  <Link to={`/subjects/${focusSubject.id}`} viewTransition className="underline-offset-4 hover:underline">{focusSubject.name}</Link>
                </h2>
                <p className="text-foreground-soft">
                  {focusPath.doneCount} of {focusPath.stages.length} steps done
                </p>
              </div>
              <div className="mt-7" style={subjectStyle(focusSubject.id)}>
                <LearningPath
                  id={focusSubject.id}
                  stages={focusPath.stages}
                  currentKey={next?.key}
                  label={`Learning path for ${focusSubject.name}`}
                  onSelect={(stage) => navigate(stageUrl(focusSubject.id, stage), { viewTransition: true })}
                />
              </div>
            </m.section>

            <div className="grid grid-cols-1 gap-x-12 gap-y-12 lg:grid-cols-12">
              {tasks.length > 0 && (
                <m.section {...reached} variants={LIFT} className="lg:col-span-5">
                  <h2 className="text-xl font-bold">Quick wins for today</h2>
                  <ul className="mt-2">
                    {tasks.map((task) => (
                      <TaskRow key={task.key} task={task} disabled={busy} />
                    ))}
                  </ul>
                </m.section>
              )}

              <m.section {...reached} variants={LIFT} className={tasks.length > 0 ? "lg:col-span-4" : "lg:col-span-8"}>
                <h2 className="text-xl font-bold">Recent</h2>
                {recentActivity.length === 0 && (
                  <p className="mt-3 text-foreground-soft">Upload a PDF or take a quiz and it will show up here.</p>
                )}
                <ul className="mt-2">
                  {recentActivity.map((item) => {
                    const Icon = item.icon;

                    return (
                      <li key={item.key}>
                        <Link to={item.to} viewTransition className="group flex items-center gap-3 py-2.5">
                          <Icon size={18} className="shrink-0 text-muted-foreground" />
                          <span className="min-w-0 flex-1 truncate underline-offset-4 group-hover:underline">{item.label}</span>
                          {item.result !== null ? (
                            <span className={`font-bold tabular-nums ${TONE_TEXT[scoreTone(item.result)]}`}>{item.result}%</span>
                          ) : (
                            <span className="text-sm text-muted-foreground">{formatDate(item.date)}</span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </m.section>

              <m.div {...reached} variants={LIFT} className={tasks.length > 0 ? "lg:col-span-3" : "lg:col-span-4"}>
                <WeekStrip week={week} today={study.today} />
              </m.div>
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div>
      {ready && focusSubject && (
        <MiniHeader
          progress={hero.progress}
          mastery={mastery}
          streak={study.streak}
          next={next ? `${focusSubject.name}: ${next.nextTitle.toLowerCase()}` : `${focusSubject.name}: path complete`}
          onContinue={continueStudying}
          disabled={busy}
        />
      )}

      <m.main
        variants={STAGGER}
        initial="hidden"
        animate="show"
        className="mx-auto max-w-7xl space-y-8 px-4 pt-6 sm:px-8 lg:space-y-10 lg:pt-10"
      >
        {renderHero()}
        {renderBody()}
      </m.main>

      <WritingScene
        open={busy}
        title={startingExam ? "Writing your exam" : "Writing your practice quiz"}
        detail={
          startingExam
            ? `Reading every lecture in ${examSubject?.name} to write 15 questions.`
            : `Five questions on ${weakest?.topic}.`
        }
      />
    </div>
  );
}

export default Dashboard;
