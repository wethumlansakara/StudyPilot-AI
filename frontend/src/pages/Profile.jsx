import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Calendar, Mail, ShieldCheck, User } from "lucide-react";

import { deleteMyAccount, getCurrentUser } from "../api/api";
import Navbar from "../components/Navbar";

function Profile() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    async function loadUser() {
      try {
        setError("");

        const data = await getCurrentUser();

        setUser(data);
      } catch (err) {
        setError(
          err.message || "Could not load your profile."
        );
      } finally {
        setLoading(false);
      }
    }

    loadUser();
  }, []);

  function formatDate(value) {
    if (!value) return "";
    return new Date(value).toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  async function handleDeleteAccount(event) {
    event.preventDefault();

    if (!deletePassword) {
      setDeleteError("Please enter your password to confirm.");
      return;
    }

    try {
      setDeleting(true);
      setDeleteError("");

      await deleteMyAccount(deletePassword);

      localStorage.removeItem("access_token");
      navigate("/login");
    } catch (err) {
      setDeleteError(
        err.message || "Could not delete your account."
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="min-h-screen bg-page text-foreground">
      <Navbar />

      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">

        <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
          Profile
        </p>

        <h2 className="mt-2 text-3xl font-bold">
          Your account
        </h2>

        {loading ? (
          <p className="mt-6 text-foreground-soft">
            Loading your profile...
          </p>
        ) : error ? (
          <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
            {error}
          </div>
        ) : (
          <>

            <div className="mt-8 rounded-2xl border border-border bg-surface p-8">

              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600/10 text-2xl font-bold text-indigo-500">
                  {user.name?.charAt(0).toUpperCase()}
                </div>

                <div>
                  <p className="text-xl font-semibold text-foreground">
                    {user.name}
                  </p>

                  {user.is_admin && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-indigo-600/10 px-2.5 py-0.5 text-xs font-semibold text-indigo-500">
                      <ShieldCheck size={12} />
                      Admin
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-8 space-y-4 border-t border-border pt-6">

                <div className="flex items-center gap-3 text-sm">
                  <User size={16} className="text-muted-foreground" />
                  <span className="text-muted-foreground">Name</span>
                  <span className="ml-auto font-medium text-foreground">
                    {user.name}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-sm">
                  <Mail size={16} className="text-muted-foreground" />
                  <span className="text-muted-foreground">Email</span>
                  <span className="ml-auto font-medium text-foreground">
                    {user.email}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-sm">
                  <Calendar size={16} className="text-muted-foreground" />
                  <span className="text-muted-foreground">Member since</span>
                  <span className="ml-auto font-medium text-foreground">
                    {formatDate(user.created_at)}
                  </span>
                </div>

              </div>

            </div>

            {/* Danger Zone */}
            <div className="mt-6 rounded-2xl border border-red-500/30 bg-red-500/5 p-8">

              <div className="flex items-center gap-2 text-red-400">
                <AlertTriangle size={18} />
                <p className="text-sm font-semibold uppercase tracking-wide">
                  Danger Zone
                </p>
              </div>

              <p className="mt-3 text-sm text-foreground-soft">
                Permanently delete your account and all of your subjects,
                study materials, summaries, quizzes and flashcards. This
                cannot be undone.
              </p>

              {!showDeleteConfirm ? (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="mt-5 rounded-xl border border-red-500/40 bg-red-500/10 px-5 py-2.5 text-sm font-semibold text-red-400 transition hover:bg-red-500/20"
                >
                  Delete Account
                </button>
              ) : (
                <form
                  onSubmit={handleDeleteAccount}
                  className="mt-5 space-y-3"
                >

                  <label
                    htmlFor="delete-password"
                    className="block text-sm font-medium text-foreground-soft"
                  >
                    Enter your password to confirm
                  </label>

                  <input
                    id="delete-password"
                    type="password"
                    value={deletePassword}
                    onChange={(event) =>
                      setDeletePassword(event.target.value)
                    }
                    placeholder="Your password"
                    disabled={deleting}
                    className="w-full rounded-xl border border-border bg-page px-4 py-3 text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-60"
                  />

                  {deleteError && (
                    <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-400">
                      {deleteError}
                    </div>
                  )}

                  <div className="flex gap-3">
                    <button
                      type="submit"
                      disabled={deleting}
                      className="rounded-xl bg-red-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {deleting
                        ? "Deleting..."
                        : "Yes, delete my account"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        setDeletePassword("");
                        setDeleteError("");
                      }}
                      disabled={deleting}
                      className="rounded-xl border border-border px-5 py-2.5 text-sm font-semibold text-foreground-soft transition hover:bg-hover disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  </div>

                </form>
              )}

            </div>

          </>
        )}

      </main>
    </div>
  );
}

export default Profile;
