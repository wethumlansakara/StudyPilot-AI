import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bot,
  BookOpen,
  FileText,
  Sparkles,
  TrendingUp,
  Upload,
} from "lucide-react";

import {
  getCurrentUser,
  getDocuments,
  getProgress,
  getSubjects,
} from "../api/api";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import StatCard from "../components/StatCard";
import EmptyState from "../components/EmptyState";

const QUICK_ACTIONS = [
  {
    label: "Add Subject",
    description: "Organize a new topic",
    icon: BookOpen,
    path: "/subjects",
  },
  {
    label: "Upload Material",
    description: "Add a lecture PDF",
    icon: Upload,
    path: "/ai-assistant",
  },
  {
    label: "Ask AI",
    description: "Chat with your notes",
    icon: Bot,
    path: "/ai-assistant",
  },
  {
    label: "View Progress",
    description: "Scores and weak areas",
    icon: BarChart3,
    path: "/progress",
  },
];

function greeting() {
  const hour = new Date().getHours();

  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function Dashboard() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [progress, setProgress] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadDashboard() {
      try {
        setError("");

        const [userData, subjectsData, documentsData, progressData] =
          await Promise.all([
            getCurrentUser(),
            getSubjects(),
            getDocuments(),
            getProgress(),
          ]);

        setUser(userData);
        setSubjects(subjectsData.subjects || []);
        setDocuments(documentsData.documents || []);
        setProgress(progressData);
      } catch (err) {
        setError(
          err.message || "Could not load dashboard."
        );

        if (!localStorage.getItem("access_token")) {
          navigate("/login");
        }
      } finally {
        setLoading(false);
      }
    }

    loadDashboard();
  }, [navigate]);

  const subjectNameById = useMemo(() => {
    const map = {};
    for (const subject of subjects) {
      map[subject.id] = subject.name;
    }
    return map;
  }, [subjects]);

  const recentSubjects = useMemo(
    () => subjects.slice(0, 4),
    [subjects]
  );

  const recentActivity = useMemo(() => {
    const attemptItems = (progress?.recent_attempts || []).map(
      (attempt) => ({
        id: `attempt-${attempt.id}`,
        date: attempt.created_at,
        label:
          attempt.score_percent !== null
            ? `Scored ${attempt.score_percent}% on ${attempt.quiz_title}`
            : `Attempted ${attempt.quiz_title}`,
        subtitle: attempt.subject_name,
        onClick: () =>
          navigate(
            `/subjects/${attempt.subject_id}/quizzes/${attempt.quiz_id}`
          ),
      })
    );

    const uploadItems = documents.slice(0, 6).map((doc) => ({
      id: `doc-${doc.id}`,
      date: doc.created_at,
      label: `Uploaded ${doc.filename}`,
      subtitle: subjectNameById[doc.subject_id] || "",
      onClick: () => navigate(`/subjects/${doc.subject_id}`),
    }));

    return [...attemptItems, ...uploadItems]
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 6);
  }, [progress, documents, subjectNameById, navigate]);

  function formatDate(value) {
    if (!value) return "";
    return new Date(value).toLocaleDateString();
  }

  return (
    <div className="min-h-screen bg-page text-foreground">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">

        {loading ? (
          <p className="text-foreground-soft">
            Loading your StudyPilot workspace...
          </p>
        ) : error ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-400">
            {error}
          </div>
        ) : (
          <>

            {/* Header */}
            <div>
              <h2 className="text-3xl font-bold">
                {greeting()}, {user?.name} 👋
              </h2>

              <p className="mt-2 text-foreground-soft">
                Ready to continue your learning?
              </p>
            </div>

            {/* Quick Stats */}
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Subjects"
                value={subjects.length}
                icon={BookOpen}
              />
              <StatCard
                label="Study Materials"
                value={documents.length}
                icon={FileText}
              />
              <StatCard
                label="Quizzes Taken"
                value={progress?.overview.total_quiz_attempts ?? 0}
                icon={Sparkles}
              />
              <StatCard
                label="Average Score"
                value={
                  progress?.overview.average_score_percent !== null &&
                  progress?.overview.average_score_percent !== undefined
                    ? `${progress.overview.average_score_percent}%`
                    : "—"
                }
                icon={TrendingUp}
              />
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-3">

              {/* Continue Studying */}
              <section className="lg:col-span-2">

                <h3 className="text-xl font-bold">
                  Continue Studying
                </h3>

                {recentSubjects.length === 0 ? (
                  <div className="mt-4">
                    <EmptyState
                      icon={BookOpen}
                      title="No subjects yet"
                      description="Create your first subject to organize your studies."
                      actionLabel="Add Subject"
                      onAction={() => navigate("/subjects")}
                    />
                  </div>
                ) : (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {recentSubjects.map((subject) => (
                      <button
                        type="button"
                        key={subject.id}
                        onClick={() =>
                          navigate(`/subjects/${subject.id}`)
                        }
                        className="rounded-2xl border border-border bg-surface p-5 text-left transition hover:border-indigo-500/50 hover:bg-hover"
                      >
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600/10 font-bold text-indigo-500">
                          {subject.name?.charAt(0).toUpperCase()}
                        </div>

                        <p className="mt-3 font-semibold text-foreground">
                          {subject.name}
                        </p>

                        <p className="mt-1 text-xs text-muted-foreground">
                          {subject.total_documents} materials · {subject.total_chunks} chunks
                        </p>
                      </button>
                    ))}
                  </div>
                )}

                {/* Quick Actions */}
                <h3 className="mt-10 text-xl font-bold">
                  What would you like to do?
                </h3>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {QUICK_ACTIONS.map((action) => {
                    const Icon = action.icon;

                    return (
                      <button
                        type="button"
                        key={action.label}
                        onClick={() => navigate(action.path)}
                        className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-5 text-left transition hover:border-indigo-500/50 hover:bg-hover"
                      >
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-500">
                          <Icon size={20} />
                        </div>

                        <div>
                          <p className="font-semibold text-foreground">
                            {action.label}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {action.description}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

              </section>

              {/* Recent Activity */}
              <section>
                <h3 className="text-xl font-bold">
                  Recent Activity
                </h3>

                {recentActivity.length === 0 ? (
                  <div className="mt-4 rounded-2xl border border-dashed border-border bg-surface/50 px-5 py-10 text-center text-sm text-foreground-soft">
                    Nothing here yet — upload a material or take a quiz to get started.
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {recentActivity.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={item.onClick}
                        className="flex w-full items-start justify-between gap-3 rounded-xl border border-border bg-surface p-4 text-left transition hover:border-indigo-500/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {item.label}
                          </p>
                          {item.subtitle && (
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {item.subtitle}
                            </p>
                          )}
                        </div>

                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatDate(item.date)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

            </div>

          </>
        )}

      </main>

      <Footer />
    </div>
  );
}

export default Dashboard;
