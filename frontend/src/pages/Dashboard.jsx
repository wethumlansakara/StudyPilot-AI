import { useMemo, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { m } from "framer-motion";
import {
  ArrowRight,
  Bookmark,
  Bot,
  CalendarCheck,
  CalendarClock,
  Check,
  FileText,
  FileUp,
  Flame,
  GraduationCap,
  Layers,
  Play,
  Plus,
  Target,
  Zap,
} from "lucide-react";

import { generateQuiz, startExam } from "../api/api";
import MasteryOrb3D from "../components/dashboard/MasteryOrb3D";
import LearningPath from "../components/LearningPath";
import ScoreRing from "../components/ui/ScoreRing";
import PathBar from "../components/ui/PathBar";
import TactileButton from "../components/ui/TactileButton";
import TiltCard3D from "../components/ui/TiltCard3D";
import { plural, scoreTone, subjectAccent, TONE_TEXT } from "../components/ui/helpers";
import { currentWeek } from "../lib/activity";
import { buildStudyPath, stageUrl } from "../lib/studyPath";
import "../components/ui/glass.css";

// Sections settle in one after another, and so do the tiles inside them
const STAGGER = { show: { transition: { staggerChildren: 0.07 } } };
const RISE = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 240, damping: 26 } },
};

const PANEL = "glass-panel p-5 sm:p-7";
// Makes the whole pane a link or button
const STRETCHED = "after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none";
const DECK_SIZE = 6;
// Columns that leave no folder alone on the last row
const DECK_COLUMNS = { 1: "", 2: "sm:grid-cols-2", 4: "sm:grid-cols-2" };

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
    <section className={PANEL}>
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
    <section className={`${PANEL} h-full`}>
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
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={task.onClick}
        disabled={disabled}
        className="group flex w-full items-center gap-4 py-4 text-left disabled:opacity-60"
      >
        <span className="glass-bead h-12 w-12" style={{ "--accent": task.accent }}>
          <Icon size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold">{task.title}</span>
          <span className="block truncate text-foreground-soft">{task.text}</span>
        </span>
        <ArrowRight size={20} className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-brand-500" />
      </button>
    </li>
  );
}

function LaunchTile({ tile }) {
  const { icon: Icon, title, text, accent, to, onClick, disabled } = tile;

  return (
    <TiltCard3D accent={accent} className="flex flex-col p-4 sm:p-5">
      <span className="glass-bead h-12 w-12" style={{ "--accent": accent }}>
        <Icon size={23} />
      </span>
      <h3 className="mt-5 font-display text-lg font-bold leading-tight sm:text-xl">
        {to ? (
          <Link to={to} className={STRETCHED}>{title}</Link>
        ) : (
          <button type="button" onClick={onClick} disabled={disabled} className={`text-left disabled:cursor-progress ${STRETCHED}`}>
            {title}
          </button>
        )}
      </h3>
      <p className="mt-1 line-clamp-2 text-sm text-foreground-soft sm:text-base">{text}</p>
    </TiltCard3D>
  );
}

function SubjectFolder({ subject, path, score, counts }) {
  const { hex } = subjectAccent(subject.id);

  return (
    <div className="glass-folder" style={{ "--accent": hex }}>
      <TiltCard3D accent={hex} className="flex flex-col p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="line-clamp-2 font-display text-xl font-bold leading-snug">
              <Link to={`/subjects/${subject.id}`} className={`break-words ${STRETCHED}`}>{subject.name}</Link>
            </h3>
            <p className="mt-1 line-clamp-1 text-foreground-soft">
              {path.next ? `Next: ${path.next.nextTitle.toLowerCase()}` : "Path complete"}
            </p>
          </div>
          <div className="shrink-0">
            <ScoreRing value={score} size={68} stroke={10} label="Average quiz score" />
          </div>
        </div>

        <div className="mt-auto pt-6">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium text-foreground-soft">
            {counts.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-1.5">
                <Icon size={15} />
                {text}
              </li>
            ))}
          </ul>
          <PathBar path={path} className="mt-3.5" />
        </div>
      </TiltCard3D>
    </div>
  );
}

function Dashboard() {
  const navigate = useNavigate();
  const study = useOutletContext();
  const { user, subjects, documents, quizzes, decks, attempts, progress, pathBySubject } = study;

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

      const result = await generateQuiz(weakest.subject_id, null, 5, 0, null, weakest.topic);

      navigate(`/subjects/${weakest.subject_id}/quizzes/${result.quiz.id}`);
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

      const result = await startExam(examSubject.id, 15, 30);

      navigate(`/subjects/${examSubject.id}/quizzes/${result.quiz.id}`);
    } catch (err) {
      setActionError(err.message || "Could not generate exam.");
      setStartingExam(false);
    }
  }

  // Short things worth doing today, taken from what's unfinished
  const tasks = [];

  if (weakest && Number(weakest.accuracy_percent) < 100) {
    tasks.push({
      key: "drill",
      accent: "#e11d48",
      icon: Target,
      title: buildingDrill ? "Writing your questions..." : `Drill ${weakest.topic}`,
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
      title: `Review ${plural(dueDeck.due_cards, "card")} due today`,
      text: elsewhere > 0 ? `${dueDeck.title}, and ${elsewhere} more in other decks` : dueDeck.title,
      onClick: () => navigate(`/subjects/${dueDeck.subject_id}/flashcards/${dueDeck.id}`),
    });
  }

  if (untakenQuiz) {
    tasks.push({
      key: "quiz",
      accent: "#2257f0",
      icon: untakenQuiz.is_exam ? GraduationCap : Target,
      title: `Take ${untakenQuiz.title}`,
      text: `${subjectById[untakenQuiz.subject_id].name}, not attempted yet`,
      onClick: () => navigate(`/subjects/${untakenQuiz.subject_id}/quizzes/${untakenQuiz.id}`),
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

    navigate(stageUrl(focusSubject.id, next || stages[stages.length - 1]));
  }

  // The most useful short task, or the quizzes when nothing is waiting
  function quickPractice() {
    if (tasks.length > 0) {
      tasks[0].onClick();
    } else {
      navigate(`/subjects/${focusSubject.id}?tab=quizzes`);
    }
  }

  function countsFor(subject) {
    const count = (items) => items.filter((item) => item.subject_id === subject.id).length;

    return [
      { icon: FileText, text: plural(count(documents), "PDF") },
      { icon: Target, text: `${count(quizzes)} ${count(quizzes) === 1 ? "quiz" : "quizzes"}` },
      { icon: Layers, text: plural(count(decks), "deck") },
    ];
  }

  const tiles = [
    { title: "Upload PDF", text: "Turn a lecture into study material", icon: FileUp, accent: "#2563eb", to: "/materials" },
    { title: "AI tutor", text: "Ask anything about your lectures", icon: Bot, accent: "#0891b2", to: "/ai-assistant" },
    examSubject
      ? {
          title: startingExam ? "Writing your exam..." : "Exam mode",
          text: `15 questions in 30 minutes on ${examSubject.name}`,
          icon: GraduationCap,
          accent: "#7c3aed",
          onClick: launchExam,
          disabled: busy,
        }
      : { title: "Exam mode", text: "Add a lecture PDF to unlock it", icon: GraduationCap, accent: "#7c3aed", to: "/materials" },
    { title: "Saved", text: "Questions you bookmarked", icon: Bookmark, accent: "#d97706", to: "/saved-questions" },
  ];

  function renderHero() {
    return (
      <m.section variants={RISE} className="glass-hero grid grid-cols-1 items-center gap-4 p-6 sm:p-9 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10 lg:p-11">
        <div>
          <h1 className="text-balance text-4xl font-extrabold leading-[1.05] sm:text-5xl">
            {greeting()}{firstName ? `, ${firstName}` : ""}
          </h1>

          {ready && (
            <>
              <p className="mt-3 max-w-xl text-lg text-foreground-soft">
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

              <ul className="mt-5 flex flex-wrap gap-2">
                <li className="glass-pill">
                  <Flame size={17} className={study.streak > 0 ? "text-orange-500" : "text-muted-foreground"} />
                  {study.streak > 0 ? `${study.streak}-day streak` : "No streak yet"}
                </li>
                <li className="glass-pill">
                  <CalendarCheck size={17} className="text-emerald-600 dark:text-emerald-400" />
                  {plural(daysStudied, "day")} this week
                </li>
                {study.dueCards > 0 && (
                  <li className="glass-pill">
                    <CalendarClock size={17} className="text-violet-600 dark:text-violet-400" />
                    {plural(study.dueCards, "card")} due today
                  </li>
                )}
                <li className="glass-pill">
                  <Target size={17} className="text-brand-500" />
                  {plural(overview?.total_quiz_attempts, "quiz attempt")}
                </li>
              </ul>

              <div className="mt-7 flex flex-col gap-4 sm:flex-row">
                {focusSubject ? (
                  <>
                    <TactileButton size="lg" icon={Play} onClick={continueStudying} disabled={busy} className="light-sweep">
                      Continue studying
                    </TactileButton>
                    <TactileButton
                      size="lg"
                      variant="accent"
                      icon={Zap}
                      onClick={quickPractice}
                      loading={buildingDrill}
                      disabled={startingExam}
                      className="light-sweep"
                    >
                      {buildingDrill ? "Writing questions..." : "Quick practice"}
                    </TactileButton>
                  </>
                ) : (
                  <TactileButton size="lg" icon={Plus} onClick={() => navigate("/subjects?new=1")} className="light-sweep">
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

        <MasteryOrb3D percent={mastery} className="mx-auto w-64 lg:w-80" />
      </m.section>
    );
  }

  function renderBody() {
    if (study.error) {
      return (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-600 dark:text-red-400">
          {study.error.message || "Could not load your study data."}
        </div>
      );
    }

    if (study.loading) {
      return (
        <div className="space-y-6" aria-busy="true" aria-label="Loading your study plan">
          <div className="skeleton h-40 rounded-3xl" />
          <div className="skeleton h-64 rounded-3xl" />
        </div>
      );
    }

    return (
      <m.div key="ready" variants={STAGGER} initial="hidden" animate="show" className="space-y-10">
        <m.section variants={STAGGER} aria-label="Quick launch" className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {tiles.map((tile) => (
            <m.div key={tile.accent} variants={RISE}>
              <LaunchTile tile={tile} />
            </m.div>
          ))}
        </m.section>

        {subjects.length === 0 ? (
          <m.div variants={RISE}>
            <FirstRun onStart={() => navigate("/subjects?new=1")} />
          </m.div>
        ) : (
          <>
            <m.section variants={STAGGER}>
              <m.div variants={RISE} className="flex items-baseline justify-between gap-4">
                <h2 className="text-2xl font-bold">Your subjects</h2>
                <Link to="/subjects" className="font-semibold text-brand-500 underline-offset-4 hover:underline">
                  {subjects.length > DECK_SIZE ? `See all ${subjects.length}` : "Manage"}
                </Link>
              </m.div>
              <ul className={`mt-5 grid grid-cols-1 gap-5 ${DECK_COLUMNS[deck.length] ?? "sm:grid-cols-2 xl:grid-cols-3"}`}>
                {deck.map((subject) => (
                  <m.li key={subject.id} variants={RISE}>
                    <SubjectFolder
                      subject={subject}
                      path={pathBySubject[subject.id]}
                      score={scoreBySubject[subject.id] ?? null}
                      counts={countsFor(subject)}
                    />
                  </m.li>
                ))}
              </ul>
            </m.section>

            <m.section variants={RISE} className={PANEL}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="min-w-0 truncate text-xl font-bold">
                  <Link to={`/subjects/${focusSubject.id}`} className="underline-offset-4 hover:underline">{focusSubject.name}</Link>
                </h2>
                <p className="text-foreground-soft">
                  {focusPath.doneCount} of {focusPath.stages.length} steps done
                </p>
              </div>
              <div className="mt-7">
                <LearningPath
                  stages={focusPath.stages}
                  currentKey={next?.key}
                  label={`Learning path for ${focusSubject.name}`}
                  onSelect={(stage) => navigate(stageUrl(focusSubject.id, stage))}
                />
              </div>
            </m.section>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {tasks.length > 0 && (
                <m.section variants={RISE} className={`${PANEL} lg:col-span-5`}>
                  <h2 className="text-xl font-bold">Quick wins for today</h2>
                  <ul className="mt-2">
                    {tasks.map((task) => (
                      <TaskRow key={task.key} task={task} disabled={busy} />
                    ))}
                  </ul>
                </m.section>
              )}

              <m.section variants={RISE} className={`${PANEL} ${tasks.length > 0 ? "lg:col-span-4" : "lg:col-span-8"}`}>
                <h2 className="text-xl font-bold">Recent</h2>
                {recentActivity.length === 0 && (
                  <p className="mt-3 text-foreground-soft">Upload a PDF or take a quiz and it will show up here.</p>
                )}
                <ul className="mt-2">
                  {recentActivity.map((item) => {
                    const Icon = item.icon;

                    return (
                      <li key={item.key}>
                        <Link to={item.to} className="group flex items-center gap-3 py-2.5">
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

              <m.div variants={RISE} className={tasks.length > 0 ? "lg:col-span-3" : "lg:col-span-4"}>
                <WeekStrip week={week} today={study.today} />
              </m.div>
            </div>
          </>
        )}
      </m.div>
    );
  }

  return (
    // Runs under the app layout's bottom padding, so the colour reaches the end
    <div className="glass-room -mb-24 min-h-dvh pb-24 lg:-mb-16 lg:pb-16">
      <m.main
        variants={STAGGER}
        initial="hidden"
        animate="show"
        className="mx-auto max-w-7xl space-y-8 px-4 pt-5 sm:px-8 lg:pt-8"
      >
        {renderHero()}
        {renderBody()}
      </m.main>
    </div>
  );
}

export default Dashboard;
