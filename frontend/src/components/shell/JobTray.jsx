import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import { AlertCircle, CheckCircle2, LoaderCircle, X } from "lucide-react";

import { dismissJob, dismissOpened, hideJob, retryJob, useJobs } from "../../lib/jobs";
import IconButton from "../ui/IconButton";

const LOOKS = {
  writing: { icon: LoaderCircle, tone: "animate-spin text-brand-500" },
  ready: { icon: CheckCircle2, tone: "text-emerald-600 dark:text-emerald-400" },
  failed: { icon: AlertCircle, tone: "text-rose-600 dark:text-rose-400" },
};

const textOf = (job) =>
  ({
    writing: "Being written. Carry on, we'll tell you here.",
    ready: "It's ready.",
    failed: job.error,
  })[job.status];

// What the AI is writing for another page than this one
function JobTray() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const jobs = useJobs();

  useEffect(() => {
    dismissOpened(pathname);
    dismissOpened(pathname + search);
  }, [pathname, search, jobs]);

  // The page it was started on says so itself, and a quiz is no time to be
  // interrupted
  const shown = pathname.includes("/quizzes/")
    ? []
    : jobs.filter((job) => !job.hidden && (job.status !== "writing" || job.page !== pathname));

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-3 top-18 z-40 flex flex-col gap-2 sm:left-auto sm:w-96 lg:bottom-5 lg:right-5 lg:top-auto"
    >
      <AnimatePresence>
        {shown.map((job) => {
          const { icon: Icon, tone } = LOOKS[job.status];

          return (
            <m.div
              key={job.id}
              layout="position"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
              transition={{ type: "spring", stiffness: 340, damping: 30 }}
              className="overlay pointer-events-auto flex items-center gap-3 rounded-2xl py-2 pl-4 pr-1.5"
            >
              <Icon size={20} className={`shrink-0 ${tone}`} />
              <div className="min-w-0 flex-1 py-1 leading-tight">
                <p className="truncate text-[15px] font-bold">{job.title}</p>
                <p className="mt-0.5 line-clamp-2 text-sm text-foreground-soft">{textOf(job)}</p>
              </div>

              {job.status !== "writing" && (
                <button
                  type="button"
                  onClick={() => {
                    if (job.status === "failed") {
                      retryJob(job);
                    } else {
                      dismissJob(job.id);
                      navigate(job.to, { viewTransition: true });
                    }
                  }}
                  className="h-11 shrink-0 rounded-full bg-primary px-4 text-sm font-bold text-white transition-colors hover:bg-primary-strong"
                >
                  {job.status === "failed" ? "Try again" : job.action}
                </button>
              )}

              <IconButton icon={X} size={17} label={`Hide ${job.title}`} onClick={() => (job.status === "writing" ? hideJob(job.id) : dismissJob(job.id))} />
            </m.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export default JobTray;
