import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  deleteUserAsAdmin,
  getAdminStats,
  getAdminUsers,
  getCurrentUser,
} from "../api/api";
import Navbar from "../components/Navbar";
import StatCard from "../components/StatCard";

function Admin() {
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    async function loadAdmin() {
      try {
        setError("");

        const me = await getCurrentUser();

        if (!me.is_admin) {
          navigate("/dashboard");
          return;
        }

        setCurrentUserId(me.id);

        const [statsData, usersData] = await Promise.all([
          getAdminStats(),
          getAdminUsers(),
        ]);

        setStats(statsData);
        setUsers(usersData.users || []);
      } catch (err) {
        setError(
          err.message ||
            "Could not load admin dashboard."
        );
      } finally {
        setLoading(false);
      }
    }

    loadAdmin();
  }, [navigate]);

  async function handleDeleteUser(userId, name) {
    const confirmed = window.confirm(
      `Delete "${name}"? This permanently removes their account and all of their data. This cannot be undone.`
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(userId);
      setError("");
      setSuccess("");

      await deleteUserAsAdmin(userId);

      setUsers((current) =>
        current.filter((user) => user.id !== userId)
      );

      setStats((current) =>
        current
          ? { ...current, total_users: current.total_users - 1 }
          : current
      );

      setSuccess(`${name}'s account was deleted.`);
    } catch (err) {
      setError(
        err.message || "Could not delete this user."
      );
    } finally {
      setDeletingId(null);
    }
  }

  function formatDate(value) {
    if (!value) {
      return "";
    }

    return new Date(value).toLocaleDateString();
  }

  return (
    <div className="min-h-screen bg-page text-foreground">
      <Navbar />

      {/* Main */}
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">

        {loading ? (
          <p className="text-foreground-soft">
            Loading admin dashboard...
          </p>
        ) : error && !stats ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-400">
            {error}
          </div>
        ) : (
          <>

            <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
              Admin
            </p>

            <h2 className="mt-2 text-3xl font-bold">
              Platform Overview
            </h2>

            <p className="mt-2 text-foreground-soft">
              Usage across every registered StudyPilot account.
            </p>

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

            {/* Stat Cards */}
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Total Users" value={stats.total_users} />
              <StatCard label="New Users (7d)" value={stats.new_users_last_7_days} />
              <StatCard label="Subjects" value={stats.total_subjects} />
              <StatCard label="Documents" value={stats.total_documents} />
              <StatCard label="Text Chunks" value={stats.total_chunks} />
              <StatCard label="Summaries" value={stats.total_summaries} />
              <StatCard label="Quizzes" value={stats.total_quizzes} />
              <StatCard label="Quiz Attempts" value={stats.total_quiz_attempts} />
              <StatCard label="Flashcard Decks" value={stats.total_flashcard_decks} />
              <StatCard label="Flashcards" value={stats.total_flashcards} />
            </div>

            {/* Users Table */}
            <div className="mt-10">

              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold">
                  Registered Users
                </h3>

                <span className="rounded-full bg-surface-muted px-3 py-1 text-xs text-muted-foreground">
                  {users.length}
                </span>
              </div>

              <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-surface">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-5 py-3 font-medium">Name</th>
                      <th className="px-5 py-3 font-medium">Email</th>
                      <th className="px-5 py-3 font-medium">Subjects</th>
                      <th className="px-5 py-3 font-medium">Documents</th>
                      <th className="px-5 py-3 font-medium">Joined</th>
                      <th className="px-5 py-3 font-medium">Role</th>
                      <th className="px-5 py-3 font-medium"></th>
                    </tr>
                  </thead>

                  <tbody>
                    {users.map((user) => (
                      <tr
                        key={user.id}
                        className="border-b border-border last:border-0"
                      >
                        <td className="px-5 py-3 font-medium text-foreground">
                          {user.name}
                        </td>

                        <td className="px-5 py-3 text-foreground-soft">
                          {user.email}
                        </td>

                        <td className="px-5 py-3 text-foreground-soft">
                          {user.total_subjects}
                        </td>

                        <td className="px-5 py-3 text-foreground-soft">
                          {user.total_documents}
                        </td>

                        <td className="px-5 py-3 text-foreground-soft">
                          {formatDate(user.created_at)}
                        </td>

                        <td className="px-5 py-3">
                          {user.is_admin ? (
                            <span className="rounded-full bg-indigo-600/10 px-2.5 py-0.5 text-xs font-semibold text-indigo-500">
                              Admin
                            </span>
                          ) : (
                            <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs text-muted-foreground">
                              Student
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-3 text-right">
                          {user.id !== currentUserId && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteUser(user.id, user.name)
                              }
                              disabled={deletingId === user.id}
                              className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                            >
                              {deletingId === user.id
                                ? "Deleting..."
                                : "Delete"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

            </div>

          </>
        )}

      </main>
    </div>
  );
}

export default Admin;
