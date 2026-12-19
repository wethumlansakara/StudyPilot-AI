import { useSyncExternalStore } from "react";

import { refreshStudyData } from "../api/queries";
import { buzz } from "./haptics";
import { useMounted } from "./useMounted";

// What the AI is writing: quizzes, exams, summaries and decks. It can take
// minutes, so it's kept track of out here, and <JobTray> says when something
// is ready to a student who has gone on to another page.

const listeners = new Set();

let jobs = [];
let nextId = 0;

function setJobs(next) {
  jobs = next;
  listeners.forEach((listener) => listener());
}

const isKnown = (id) => jobs.some((job) => job.id === id);
const update = (id, changes) => setJobs(jobs.map((job) => (job.id === id ? { ...job, ...changes } : job)));

export const dismissJob = (id) => setJobs(jobs.filter((job) => job.id !== id));

// Out of the way until it is ready
export const hideJob = (id) => update(id, { hidden: true });

// When signing out. What is still being written is then ignored.
export const clearJobs = () => setJobs([]);

// What someone has opened by themselves needs no announcing
export function dismissOpened(path) {
  if (jobs.some((job) => job.status === "ready" && job.to === path)) {
    setJobs(jobs.filter((job) => job.status !== "ready" || job.to !== path));
  }
}

async function runJob(job, isHere) {
  // Once is enough
  if (jobs.some((other) => other.key === job.key && other.status === "writing")) {
    return null;
  }

  const id = nextId;

  nextId += 1;
  setJobs([...jobs, { ...job, id, status: "writing", page: window.location.pathname }]);

  try {
    const result = await job.work();

    if (!isKnown(id)) {
      return null;
    }

    job.onDone?.(result);
    refreshStudyData();

    if (isHere()) {
      dismissJob(id);
      return result;
    }

    buzz("done");
    update(id, { status: "ready", hidden: false, to: job.link(result) });
  } catch (err) {
    if (!isKnown(id)) {
      return null;
    }

    if (isHere()) {
      dismissJob(id);
      throw err;
    }

    update(id, { status: "failed", hidden: false, error: err.message || "Please try again." });
  }

  return null;
}

export function retryJob(job) {
  dismissJob(job.id);
  runJob(job, () => false);
}

// Start writing something, as
//   const result = await startJob({ key, title, action, work, link, onDone })
// `work` makes the request, `onDone(result)` always runs when it worked, and
// `link(result)` is where `action` goes. The page gets the result, or the
// error, only if it's still open. Otherwise it gets null and the tray takes over,
// as it does when the same thing is already being written.
export function useStartJob() {
  const mounted = useMounted();

  return (job) => runJob(job, () => mounted.current);
}

const subscribe = (listener) => {
  listeners.add(listener);

  return () => listeners.delete(listener);
};

export const useJobs = () => useSyncExternalStore(subscribe, () => jobs);

// Whether the job with this key is still going, also after coming back
export function useIsWriting() {
  const current = useJobs();

  return (key) => current.some((job) => job.key === key && job.status === "writing");
}
