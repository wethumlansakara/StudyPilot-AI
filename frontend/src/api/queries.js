import { useMemo } from "react";
import { QueryClient, useQuery } from "@tanstack/react-query";

import {
  getCurrentUser,
  getDocuments,
  getFlashcardDecks,
  getProgress,
  getQuizzes,
  getSavedQuestions,
  getSubjects,
  getSummaries,
} from "./api";
import { buildStudyPath } from "../lib/studyPath";
import { datesFromDays } from "../lib/activity";

// Shared, cached study data. Pages show the cached copy at once and
// refresh it in the background.
export const queryClient = new QueryClient({
  defaultOptions: {
    // Offline, try anyway and say so, rather than wait without a word.
    // Kept for an hour, so a long exam doesn't empty the cache.
    queries: { staleTime: 15_000, gcTime: 3_600_000, retry: 1, networkMode: "always", refetchOnReconnect: true },
  },
});

// Call after anything that creates, changes or deletes study data
export function refreshStudyData() {
  return queryClient.invalidateQueries();
}

// Change one of the cached lists at once, ahead of the refresh:
// "subjects", "documents", "summaries", "quizzes", "decks", "saved_questions"
export function updateList(key, change) {
  queryClient.setQueryData([key], (data) => data && { ...data, [key]: change(data[key] || NONE) });
}

// One item of a cached list, if it's there. For pages that load their own
// copy but want to show its title from the start.
export function cachedItem(key, id) {
  return queryClient.getQueryData([key])?.[key]?.find((item) => String(item.id) === String(id));
}

const NONE = [];

// A whole cached list, or an empty one if it isn't there
export function cachedList(key) {
  return queryClient.getQueryData([key])?.[key] || NONE;
}

const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => getCurrentUser() });
const useProgress = () => useQuery({ queryKey: ["progress"], queryFn: () => getProgress() });

const useList = (key, queryFn) =>
  useQuery({ queryKey: [key], queryFn, select: (data) => data[key] || NONE });

export function useSavedQuestions() {
  return useList("saved_questions", () => getSavedQuestions());
}

export function useStudyData() {
  const me = useMe();
  const progress = useProgress();
  const subjectsQuery = useList("subjects", () => getSubjects());
  const documentsQuery = useList("documents", () => getDocuments());
  const summariesQuery = useList("summaries", () => getSummaries());
  const quizzesQuery = useList("quizzes", () => getQuizzes());
  const decksQuery = useList("decks", () => getFlashcardDecks());

  const queries = [me, progress, subjectsQuery, documentsQuery, summariesQuery, quizzesQuery, decksQuery];

  const subjects = subjectsQuery.data || NONE;
  const documents = documentsQuery.data || NONE;
  const summaries = summariesQuery.data || NONE;
  const quizzes = quizzesQuery.data || NONE;
  const decks = decksQuery.data || NONE;
  const attempts = progress.data?.recent_attempts || NONE;

  const pathBySubject = useMemo(() => {
    const of = (items, id) => items.filter((item) => Number(item.subject_id) === Number(id));

    return Object.fromEntries(
      subjects.map((subject) => [
        subject.id,
        buildStudyPath({
          documents: of(documents, subject.id),
          summaries: of(summaries, subject.id),
          decks: of(decks, subject.id),
          quizzes: of(quizzes, subject.id),
        }),
      ])
    );
  }, [subjects, documents, summaries, decks, quizzes]);

  // Kept by the backend, so deleting a PDF or quiz never shortens it
  const activity = progress.data?.activity || null;
  const activityDates = useMemo(() => datesFromDays(activity?.days || NONE), [activity]);

  return {
    user: me.data || null,
    progress: progress.data || null,
    subjects,
    documents,
    summaries,
    quizzes,
    decks,
    attempts,
    pathBySubject,
    activityDates,
    streak: activity?.current_streak || 0,
    today: activity?.today || null,
    dueCards: decks.reduce((sum, deck) => sum + Number(deck.due_cards || 0), 0),
    loading: queries.some((query) => query.isPending),
    checkingSubjects: subjectsQuery.isFetching,
    // Cached data stays on screen when only refreshing it failed
    error: queries.find((query) => query.isLoadingError)?.error || null,
  };
}
