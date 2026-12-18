import { useEffect, useMemo, useReducer, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import { Bookmark, FileText, GraduationCap, ShieldCheck, Trash2, Users } from "lucide-react";

import {
  deleteUserAsAdmin,
  getAdminStats,
  getAdminUsers,
  getCurrentUser,
} from "../api/api";
import BarRows from "../components/charts/BarRows";
import Columns from "../components/charts/Columns";
import PageBody from "../components/PageBody";
import PageHeader from "../components/PageHeader";
import Alert from "../components/ui/Alert";
import IconButton from "../components/ui/IconButton";
import SearchField from "../components/ui/SearchField";
import Segmented from "../components/ui/Segmented";
import Select from "../components/ui/Select";
import StatTiles from "../components/ui/StatTiles";
import { Loading, RowsSkeleton, TilesSkeleton } from "../components/ui/Skeletons";
import { formatDate, initials, plural } from "../components/ui/helpers";
import { perWeek } from "../lib/activity";
import { confirmAction } from "../lib/confirm";

const WEEKS = 8;

const COMPARE = {
  newest: (a, b) => new Date(b.created_at) - new Date(a.created_at),
  name: (a, b) => (a.name || "").localeCompare(b.name || ""),
  pdfs: (a, b) => b.total_documents - a.total_documents,
  subjects: (a, b) => b.total_subjects - a.total_subjects,
};

const ROW_GRID = "md:grid-cols-[minmax(0,2.4fr)_5rem_4rem_8rem_6rem_2.75rem]";

function Admin() {
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [currentUserId, setCurrentUserId] = useState(null);

  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloads, reload] = useReducer((count) => count + 1, 0);
  const [success, setSuccess] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    async function loadAdmin() {
      try {
        setError("");

        const me = await getCurrentUser();

        if (!me.is_admin) {
          navigate("/dashboard", { viewTransition: true });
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
  }, [navigate, reloads]);

  async function handleDeleteUser(userId, name) {
    const confirmed = await confirmAction({
      title: `Delete "${name}"?`,
      text: "This permanently removes their account and all of their data. This cannot be undone.",
      action: "Delete user",
    });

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

  const visibleUsers = useMemo(() => {
    const term = search.trim().toLowerCase();

    return users
      .filter((user) => role === "all" || Boolean(user.is_admin) === (role === "admin"))
      .filter((user) => !term || [user.name, user.email].some((text) => text?.toLowerCase().includes(term)))
      .sort(COMPARE[sortBy]);
  }, [users, search, role, sortBy]);

  const signUps = useMemo(() => perWeek(users.map((user) => user.created_at), WEEKS), [users]);

  const adminCount = users.filter((user) => user.is_admin).length;

  function renderBody() {
    const content = [
      ["Subjects", stats.total_subjects],
      ["PDFs", stats.total_documents],
      ["Summaries", stats.total_summaries],
      ["Quizzes", stats.total_quizzes],
      ["Flashcard decks", stats.total_flashcard_decks],
      ["Flashcards", stats.total_flashcards],
    ].map(([label, value]) => ({ key: label, label, value: Number(value) }));

    return (
      <div className="space-y-12">
        <AnimatePresence initial={false}>
          {(error || success) && (
            <m.div
              key={error || success}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <Alert
                tone={error ? "error" : "success"}
                onDismiss={() => {
                  setError("");
                  setSuccess("");
                }}
              >
                {error || success}
              </Alert>
            </m.div>
          )}
        </AnimatePresence>

        <StatTiles
          items={[
            { label: "Users", icon: Users, value: Number(stats.total_users), caption: `${stats.new_users_last_7_days} new this week` },
            { label: "PDFs", icon: FileText, value: Number(stats.total_documents), caption: `${Number(stats.total_chunks).toLocaleString()} chunks indexed` },
            { label: "Quiz attempts", icon: GraduationCap, value: Number(stats.total_quiz_attempts), caption: `On ${Number(stats.total_quizzes).toLocaleString()} quizzes` },
            { label: "Saved questions", icon: Bookmark, value: Number(stats.total_saved_questions), caption: "Across all accounts" },
          ]}
        />

        <div className="grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-2">
          <section className="flex min-w-0 flex-col">
            <h2 className="text-xl font-bold">New accounts</h2>
            <p className="mb-6 mt-1 text-foreground-soft">Sign-ups in each of the last {WEEKS} weeks.</p>
            <div className="flex min-h-56 flex-1 flex-col">
              <Columns columns={signUps} label="New accounts per week" />
            </div>
          </section>

          <section className="min-w-0">
            <h2 className="text-xl font-bold">What people have made</h2>
            <p className="mb-3 mt-1 text-foreground-soft">Totals across every account.</p>
            <BarRows rows={content} max={Math.max(1, ...content.map((row) => row.value))} label="Content totals" />
          </section>
        </div>

        <section>
          <h2 className="text-2xl font-bold">Registered users</h2>

          <div className="mt-4 flex flex-col gap-3 lg:flex-row">
            <SearchField value={search} onChange={setSearch} label="Search name or email" className="flex-1" />
            <div className="flex flex-col gap-3 sm:flex-row">
              <Segmented
                label="Role"
                value={role}
                onChange={setRole}
                options={[
                  { value: "all", label: "All", count: users.length },
                  { value: "student", label: "Students", count: users.length - adminCount },
                  { value: "admin", label: "Admins", count: adminCount },
                ]}
              />
              <Select aria-label="Sort users" value={sortBy} onChange={(event) => setSortBy(event.target.value)} className="sm:w-44">
                <option value="newest">Newest first</option>
                <option value="name">Name A to Z</option>
                <option value="pdfs">Most PDFs</option>
                <option value="subjects">Most subjects</option>
              </Select>
            </div>
          </div>

          <p className="sr-only" aria-live="polite">{plural(visibleUsers.length, "user")} shown</p>

          <div className="open-list mt-5">
            {/* Column labels (desktop) */}
            <div aria-hidden="true" className={`hidden gap-4 py-3 text-sm font-semibold text-muted-foreground md:grid ${ROW_GRID}`}>
              <span>User</span>
              <span className="text-right">Subjects</span>
              <span className="text-right">PDFs</span>
              <span className="pl-4">Joined</span>
              <span>Role</span>
            </div>

            {visibleUsers.length === 0 ? (
              <p className="px-5 py-12 text-center text-lg text-foreground-soft">
                No users match.
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setRole("all");
                  }}
                  className="ml-3 font-semibold text-brand-500 underline underline-offset-4"
                >
                  Clear filters
                </button>
              </p>
            ) : (
              <ul className="divide-y divide-hairline">
                <AnimatePresence initial={false}>
                  {visibleUsers.map((user) => {
                    const isMe = user.id === currentUserId;

                    return (
                      <m.li
                        key={user.id}
                        layout="position"
                        exit={{ opacity: 0, x: -40, transition: { duration: 0.22 } }}
                        className={`open-row grid min-h-18 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-3 ${ROW_GRID}`}
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-500/15 font-display font-bold text-brand-500">
                            {initials(user.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold">
                              {user.name}
                              {isMe && <span className="ml-2 font-normal text-muted-foreground">(you)</span>}
                            </p>
                            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
                          </div>
                        </div>

                        {/* Mobile: one meta line under the name */}
                        <p className="col-span-2 row-start-2 pl-14.5 text-sm text-foreground-soft md:hidden">
                          {plural(user.total_subjects, "subject")}, {plural(user.total_documents, "PDF")}, joined {formatDate(user.created_at, true)}
                          {user.is_admin ? ", admin" : ""}
                        </p>

                        <span className="hidden text-right tabular-nums md:block">{user.total_subjects}</span>
                        <span className="hidden text-right tabular-nums md:block">{user.total_documents}</span>
                        <span className="hidden pl-4 text-foreground-soft md:block">{formatDate(user.created_at)}</span>
                        <span className="hidden md:block">
                          {user.is_admin ? (
                            <span className="flex items-center gap-1.5 font-semibold text-brand-500">
                              <ShieldCheck size={17} />
                              Admin
                            </span>
                          ) : (
                            <span className="text-foreground-soft">Student</span>
                          )}
                        </span>

                        <span className="col-start-2 row-start-1 flex min-h-11 justify-end md:col-start-auto md:row-start-auto">
                          {!isMe && (
                            <IconButton
                              icon={Trash2}
                              tone="danger"
                              label={`Delete ${user.name}`}
                              onClick={() => handleDeleteUser(user.id, user.name)}
                              disabled={deletingId === user.id}
                            />
                          )}
                        </span>
                      </m.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            )}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Admin" description="Usage across every registered StudyPilot account." />

      <PageBody>
        {loading || (!stats && !error) ? (
          <Loading label="Loading usage">
            <TilesSkeleton />
            <RowsSkeleton rows={6} lead="h-11 w-11 rounded-full" buttons={0} className="mt-12" />
          </Loading>
        ) : error && !stats ? (
          <Alert
            onRetry={() => {
              setLoading(true);
              reload();
            }}
          >
            {error}
          </Alert>
        ) : (
          renderBody()
        )}
      </PageBody>
    </div>
  );
}

export default Admin;
