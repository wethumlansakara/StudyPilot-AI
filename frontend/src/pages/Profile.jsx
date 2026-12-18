import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import { CalendarDays, KeyRound, Layers, Mail, RotateCcw, ShieldCheck, Target, Trash2, User } from "lucide-react";

import { deleteMyAccount, getCurrentUser, getProgress } from "../api/api";
import PageBody from "../components/PageBody";
import PageHeader from "../components/PageHeader";
import Alert from "../components/ui/Alert";
import StatTiles from "../components/ui/StatTiles";
import TactileButton from "../components/ui/TactileButton";
import TextField from "../components/ui/TextField";
import { formatDate, initials } from "../components/ui/helpers";

function Profile() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [overview, setOverview] = useState(null);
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

    // Study stats are a bonus: the profile still works without them
    getProgress()
      .then((progress) => setOverview(progress.overview || null))
      .catch(() => {});
  }, []);

  function cancelDelete() {
    setShowDeleteConfirm(false);
    setDeletePassword("");
    setDeleteError("");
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

  const averageScore =
    overview?.average_score_percent !== null && overview?.average_score_percent !== undefined
      ? Number(overview.average_score_percent)
      : null;

  const details = user && [
    { icon: User, label: "Name", value: user.name },
    { icon: Mail, label: "Email", value: user.email },
    { icon: CalendarDays, label: "Member since", value: formatDate(user.created_at) },
    { icon: ShieldCheck, label: "Role", value: user.is_admin ? "Administrator" : "Student" },
  ];

  return (
    <div>
      <PageHeader
        width="max-w-5xl"
        badge={
          user && (
            <span
              aria-hidden="true"
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-primary font-display text-2xl font-extrabold text-white sm:h-22 sm:w-22 sm:text-4xl"
            >
              {initials(user.name)}
            </span>
          )
        }
        title={user?.name || "Your account"}
        description={user && `Learning with StudyPilot since ${formatDate(user.created_at)}`}
      />

      <PageBody width="max-w-5xl">
        {loading ? (
          <div className="space-y-5" aria-busy="true">
            <div className="skeleton h-32" />
            <div className="skeleton h-64" />
          </div>
        ) : error ? (
          <Alert>{error}</Alert>
        ) : (
          <div className="space-y-5">
            {overview && (
              <StatTiles
                className="lg:grid-cols-3! max-sm:[&>:last-child]:col-span-2 sm:grid-cols-3"
                items={[
                  { label: "Average score", icon: Target, value: averageScore, suffix: "%", caption: "Across graded quizzes" },
                  { label: "Quiz attempts", icon: RotateCcw, value: Number(overview.total_quiz_attempts), caption: "Since you joined" },
                  { label: "Cards known", icon: Layers, value: Number(overview.total_known_flashcards), caption: "Marked as Got it" },
                ]}
              />
            )}

            <section className="panel px-5 py-5 sm:px-7 sm:py-6">
              <h2 className="text-xl font-bold">Account details</h2>
              <dl className="mt-2 divide-y divide-border">
                {details.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="grid grid-cols-1 gap-x-4 gap-y-1 py-4 sm:grid-cols-[13rem_1fr] sm:items-center">
                    <dt className="flex items-center gap-3 text-foreground-soft">
                      <Icon size={18} className="text-muted-foreground" />
                      {label}
                    </dt>
                    <dd className="min-w-0 break-words font-semibold max-sm:pl-7.5">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="panel border-rose-500/40! p-5 sm:p-7">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-xl font-bold">Delete account</h2>
                  <p className="mt-1 max-w-xl text-foreground-soft">
                    This permanently removes your account along with every subject,
                    PDF, summary, quiz and flashcard. It can't be undone.
                  </p>
                </div>

                {!showDeleteConfirm && (
                  <TactileButton
                    variant="danger"
                    icon={Trash2}
                    onClick={() => setShowDeleteConfirm(true)}
                    className="shrink-0"
                  >
                    Delete account
                  </TactileButton>
                )}
              </div>

              <AnimatePresence initial={false}>
                {showDeleteConfirm && (
                  <m.form
                    key="confirm"
                    onSubmit={handleDeleteAccount}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 30 }}
                    className="-mx-1 overflow-hidden"
                  >
                    <div className="max-w-md space-y-4 p-1 pb-2 pt-5">
                      <TextField
                        id="delete-password"
                        label="Enter your password to confirm"
                        icon={KeyRound}
                        type="password"
                        value={deletePassword}
                        onChange={(event) =>
                          setDeletePassword(event.target.value)
                        }
                        placeholder="Your password"
                        autoComplete="current-password"
                        disabled={deleting}
                        autoFocus
                      />

                      {deleteError && <Alert>{deleteError}</Alert>}

                      <div className="flex flex-col-reverse gap-3 sm:flex-row">
                        <TactileButton
                          variant="secondary"
                          onClick={cancelDelete}
                          disabled={deleting}
                        >
                          Cancel
                        </TactileButton>

                        <TactileButton
                          type="submit"
                          variant="danger"
                          icon={Trash2}
                          loading={deleting}
                        >
                          {deleting
                            ? "Deleting..."
                            : "Yes, delete my account"}
                        </TactileButton>
                      </div>
                    </div>
                  </m.form>
                )}
              </AnimatePresence>
            </section>
          </div>
        )}
      </PageBody>
    </div>
  );
}

export default Profile;
