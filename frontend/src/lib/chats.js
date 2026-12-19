import { useSyncExternalStore } from "react";

import { streamStudyPilot } from "../api/api";
import { queryClient } from "../api/queries";
import { currentUserId } from "./session";

// Conversations with the tutor, one per subject or PDF. They live outside the
// pages, so an answer carries on while the student looks at something else,
// and are kept in this browser, so a reload doesn't lose them.

const PREFIX = "studypilot_chat:";
const MAX_CHATS = 20;
const MAX_ENTRIES = 40;

// How much of the conversation goes along with a follow-up question
const HISTORY_EXCHANGES = 3;
const HISTORY_ANSWER_CHARS = 4000;

// Text arrives in uneven bursts. It's shown at a steady pace instead, a
// share of what's waiting at a time, so it never falls far behind.
const REVEAL_MS = 40;
const REVEAL_SHARE = 6;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const listeners = new Set();
// storage key -> { entries, asking }
const chats = new Map();
// storage key -> the AbortController of the answer being written
const requests = new Map();

// Each account has its own, as a browser can be shared
export const chatKey = (scopeType, scopeId) => `${PREFIX}${currentUserId()}:${scopeType}:${scopeId ?? "all"}`;

function read(key) {
  try {
    const { entries } = JSON.parse(localStorage.getItem(key));

    // The page was closed while this one was being written
    return entries.map((entry) =>
      entry.streaming
        ? { ...entry, streaming: false, error: entry.answer ? "" : "This answer was interrupted." }
        : entry
    );
  } catch {
    return [];
  }
}

function getChat(key) {
  if (!chats.has(key)) {
    chats.set(key, { entries: read(key), asking: false });
  }

  return chats.get(key);
}

const storedKeys = (prefix) => Object.keys(localStorage).filter((key) => key.startsWith(prefix));

function save(key) {
  const { entries } = getChat(key);

  try {
    if (entries.length === 0) {
      localStorage.removeItem(key);
      return;
    }

    localStorage.setItem(key, JSON.stringify({ at: Date.now(), entries: entries.slice(-MAX_ENTRIES) }));

    // Only the latest conversations are kept
    storedKeys(PREFIX)
      .map((stored) => ({ stored, at: JSON.parse(localStorage.getItem(stored)).at }))
      .sort((a, b) => b.at - a.at)
      .slice(MAX_CHATS)
      .forEach(({ stored }) => localStorage.removeItem(stored));
  } catch {
    // Storage is full or blocked: the conversation lasts until a reload
  }
}

function change(key, changes) {
  chats.set(key, { ...getChat(key), ...changes });
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

export function useChat(key) {
  return useSyncExternalStore(subscribe, () => getChat(key));
}

export function updateEntry(key, entryId, changes, keep = true) {
  change(key, {
    entries: getChat(key).entries.map((entry) => (entry.id === entryId ? { ...entry, ...changes } : entry)),
  });

  if (keep) {
    save(key);
  }
}

// Finished answers, as the messages the backend expects
function historyFrom(entries) {
  return entries
    .filter((entry) => entry.answer && !entry.error)
    .slice(-HISTORY_EXCHANGES)
    .flatMap((entry) => [
      { role: "user", content: entry.question },
      { role: "assistant", content: entry.answer.slice(0, HISTORY_ANSWER_CHARS) },
    ]);
}

// Ask a question and write the answer into the conversation. `replace` is the
// id of a failed entry this one takes the place of. Resolves to the question
// if it was stopped before any answer, so it can go back in the box.
export async function ask(key, question, { subjectId, documentId, replace } = {}) {
  if (getChat(key).asking) {
    return null;
  }

  const previous = getChat(key).entries.filter((entry) => entry.id !== replace);
  const id = `${Date.now()}-${previous.length}`;
  const request = new AbortController();

  requests.set(key, request);
  change(key, {
    asking: true,
    entries: [...previous, { id, question, answer: "", sources: [], streaming: true }],
  });
  save(key);

  let received = "";
  let shown = 0;
  let unanswered = null;

  const show = (changes) => updateEntry(key, id, changes, false);

  const reveal = setInterval(() => {
    if (shown < received.length) {
      shown += Math.max(2, Math.ceil((received.length - shown) / REVEAL_SHARE));
      show({ answer: received.slice(0, shown) });
    }
  }, REVEAL_MS);

  try {
    const result = await streamStudyPilot(question, {
      subjectId: subjectId ?? null,
      documentId: documentId ?? null,
      history: historyFrom(previous),
      signal: request.signal,
      onSources: (sources) => show({ sources }),
      onToken: (piece) => {
        received += piece;
      },
    });

    // Let the last words appear at the same pace. Timers crawl in a
    // background tab, so skip that there.
    while (shown < received.length && !request.signal.aborted && !document.hidden) {
      await wait(REVEAL_MS);
    }

    show({ answer: result.answer, sources: result.sources || [] });
  } catch (err) {
    if (!request.signal.aborted) {
      show({ answer: received, error: err.message || "Could not get an AI answer." });
    } else if (received) {
      // Stopped part way: what was written is still worth keeping
      show({ answer: received });
    } else {
      change(key, { entries: getChat(key).entries.filter((entry) => entry.id !== id) });
      unanswered = question;
    }
  } finally {
    clearInterval(reveal);
    show({ streaming: false });
    requests.delete(key);
    change(key, { asking: false });
    save(key);

    // The question counts towards today's activity
    queryClient.invalidateQueries({ queryKey: ["progress"] });
  }

  return unanswered;
}

export function stopAnswer(key) {
  requests.get(key)?.abort();
}

export function clearChat(key) {
  change(key, { entries: [] });
  save(key);
}

// Everything this account has said, for when it is deleted
export function forgetMyChats() {
  const mine = `${PREFIX}${currentUserId()}:`;

  storedKeys(mine).forEach((key) => localStorage.removeItem(key));
  [...chats.keys()].filter((key) => key.startsWith(mine)).forEach((key) => chats.delete(key));
}
