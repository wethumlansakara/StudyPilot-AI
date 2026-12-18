import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  ArrowUp,
  Bot,
  FileText,
  Layers,
  Lightbulb,
  ListChecks,
  RotateCcw,
  Sparkles,
  Square,
  SquarePen,
  Target,
} from "lucide-react";

import {
  deleteSavedQuestion,
  saveQuestion,
  streamStudyPilot,
} from "../api/api";
import { queryClient } from "../api/queries";
import MarkdownContent from "./MarkdownContent";
import BookmarkButton from "./BookmarkButton";
import CitationViewer from "./CitationViewer";
import CopyButton from "./ui/CopyButton";
import Kbd from "./ui/Kbd";
import { isTypingTarget, plural } from "./ui/helpers";

const STARTERS = [
  { icon: Sparkles, text: "Summarise the key concepts in this material." },
  { icon: Lightbulb, text: "Explain the hardest topic here in simple terms." },
  { icon: ListChecks, text: "Give me 3 exam-style questions with answers." },
  { icon: Target, text: "What should I revise first, and why?" },
];

// How much of the conversation goes along with a follow-up question
const HISTORY_EXCHANGES = 3;
const HISTORY_ANSWER_CHARS = 4000;

// Text arrives in uneven bursts. It's shown at a steady pace instead, a
// share of what's waiting at a time, so it never falls far behind.
const REVEAL_MS = 40;
const REVEAL_SHARE = 6;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

const BUBBLE_SPRING = { type: "spring", stiffness: 320, damping: 30 };

const USER_BUBBLE =
  "ml-auto w-fit max-w-[88%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-primary px-5 py-3 text-white sm:max-w-[78%]";

function BotAvatar() {
  return (
    <span aria-hidden="true" className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-marker text-ink max-sm:hidden">
      <Bot size={19} />
    </span>
  );
}

// Until the first words arrive. The citations come before them, so it can
// say how far the backend has got.
function Thinking({ sources }) {
  const pages = sources.length;

  return (
    <m.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...BUBBLE_SPRING, delay: 0.12 }}
    >
      <p className="flex items-center gap-2.5 font-semibold text-foreground-soft">
        <span aria-hidden="true" className="flex gap-1">
          {[0, 1, 2].map((dot) => (
            <m.span
              key={dot}
              className="h-2 w-2 rounded-full bg-brand-500"
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.15 }}
            />
          ))}
        </span>
        {pages > 0 ? `Reading ${plural(pages, "matching page")}` : "Searching your PDFs"}
      </p>
      <div aria-hidden="true" className="mt-4 space-y-3">
        {["w-full", "w-11/12", "w-2/3"].map((width) => (
          <div key={width} className={`skeleton h-4 ${width}`} />
        ))}
      </div>
    </m.div>
  );
}

// Where an answer came from: numbered, and one click from the page itself
function SourcePills({ sources, active, onOpen }) {
  return (
    <div className="mt-5 flex flex-wrap gap-2">
      {sources.map((source, index) => {
        const isActive = active?.document_id === source.document_id && active?.page === source.page;

        return (
          <button
            key={index}
            type="button"
            onClick={() => onOpen(source)}
            disabled={!source.document_id}
            aria-pressed={isActive}
            title={`Open ${source.filename} at page ${source.page}`}
            className={`inline-flex h-10 max-w-full items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-sm font-semibold transition disabled:cursor-default ${
              isActive
                ? "border-marker bg-marker text-ink shadow-[0_0_0_4px_rgb(255_221_74/0.35)]"
                : "border-border bg-surface text-foreground hover:border-marker hover:bg-marker hover:text-ink hover:shadow-[0_0_0_4px_rgb(255_221_74/0.35)]"
            }`}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-marker text-xs font-bold tabular-nums text-ink">
              {index + 1}
            </span>
            <span className="truncate">{source.filename}</span>
            <span className="shrink-0 font-normal">page {source.page}</span>
          </button>
        );
      })}
    </div>
  );
}

// `className` sets the height. `visible` is false while the panel is kept
// mounted behind another tab.
function AiChatPanel({
  scopeType = "subject",
  scopeId = null,
  contextLabel = "",
  hasMaterial,
  // Subject to file bookmarks under. Defaults to the scope itself
  // when chatting about a whole subject.
  subjectId = null,
  visible = true,
  className = "h-[36rem]",
}) {
  const [chatHistory, setChatHistory] = useState([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);

  // The request being answered, so it can be stopped
  const requestRef = useRef(null);
  // Keep the new answer in view until the student scrolls for themselves
  const followRef = useRef(false);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  // Citation currently open in the side-by-side source viewer
  const [activeCitation, setActiveCitation] = useState(null);

  const closeCitation = useCallback(() => {
    setActiveCitation(null);
  }, []);

  const bookmarkSubjectId =
    subjectId ?? (scopeType === "subject" ? scopeId : null);

  // Leaving the page stops the answer
  useEffect(() => () => requestRef.current?.abort(), []);

  // Scroll the message list itself (not the page). This follows the text
  // down, but stops once the question reaches the top, so a long answer can
  // be read from its start while the rest is still being written.
  useEffect(() => {
    const list = scrollRef.current;
    const newest = [...(list?.querySelectorAll("[data-entry]") || [])].pop();

    if (followRef.current && newest) {
      list.scrollTo({ top: newest.offsetTop - 20 });
    }
  }, [chatHistory]);

  function stopFollowing() {
    followRef.current = false;
  }

  // Press / to start typing
  useEffect(() => {
    if (!visible) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === "/" && !isTypingTarget(event.target) && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [visible]);

  async function handleAsk(text = question, previous = chatHistory) {
    const trimmedQuestion = text.trim();

    if (!trimmedQuestion || asking) {
      return;
    }

    const id = `${Date.now()}-${previous.length}`;
    const request = new AbortController();

    requestRef.current = request;
    followRef.current = true;

    setQuestion("");
    setAsking(true);
    setChatHistory([
      ...previous,
      { id, question: trimmedQuestion, answer: "", sources: [], streaming: true },
    ]);

    let received = "";
    let shown = 0;

    const reveal = setInterval(() => {
      if (shown < received.length) {
        shown += Math.max(2, Math.ceil((received.length - shown) / REVEAL_SHARE));
        updateEntry(id, { answer: received.slice(0, shown) });
      }
    }, REVEAL_MS);

    try {
      const result = await streamStudyPilot(trimmedQuestion, {
        subjectId: scopeType === "subject" ? scopeId : null,
        documentId: scopeType === "document" ? scopeId : null,
        history: historyFrom(previous),
        signal: request.signal,
        onSources: (sources) => updateEntry(id, { sources }),
        onToken: (piece) => {
          received += piece;
        },
      });

      // Let the last words appear at the same pace. Timers crawl in a
      // background tab, so skip that there.
      while (shown < received.length && !request.signal.aborted && !document.hidden) {
        await wait(REVEAL_MS);
      }

      updateEntry(id, { answer: result.answer, sources: result.sources || [] });
    } catch (err) {
      if (!request.signal.aborted) {
        updateEntry(id, {
          answer: received,
          error: err.message || "Could not get an AI answer.",
        });
      } else if (received) {
        // Stopped part way: what was written is still worth keeping
        updateEntry(id, { answer: received });
      } else {
        setChatHistory((current) => current.filter((entry) => entry.id !== id));
        setQuestion((current) => current || trimmedQuestion);
      }
    } finally {
      clearInterval(reveal);
      updateEntry(id, { streaming: false });
      setAsking(false);
      inputRef.current?.focus({ preventScroll: true });

      // The question counts towards today's activity
      queryClient.invalidateQueries({ queryKey: ["progress"] });
    }
  }

  function handleRetry(entry) {
    handleAsk(entry.question, chatHistory.filter((item) => item.id !== entry.id));
  }

  function handleNewChat() {
    setChatHistory([]);
    setActiveCitation(null);
    inputRef.current?.focus({ preventScroll: true });
  }

  function updateEntry(entryId, changes) {
    setChatHistory((current) =>
      current.map((entry) =>
        entry.id === entryId ? { ...entry, ...changes } : entry
      )
    );
  }

  async function handleToggleSave(entry) {
    if (entry.saving) {
      return;
    }

    updateEntry(entry.id, { saving: true, saveError: "" });

    try {
      if (entry.savedId) {
        await deleteSavedQuestion(entry.savedId);

        updateEntry(entry.id, { savedId: null });
      } else {
        const result = await saveQuestion({
          question: entry.question,
          answer: entry.answer,
          sourceType: "ai_chat",
          subjectId: bookmarkSubjectId,
          citations: entry.sources,
        });

        updateEntry(entry.id, {
          savedId: result.saved_question.id,
        });
      }
    } catch (err) {
      updateEntry(entry.id, {
        saveError:
          err.message ||
          "Could not update this bookmark.",
      });
    } finally {
      updateEntry(entry.id, { saving: false });
    }
  }

  function handleQuestionKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleAsk();
    }
  }

  const ScopeIcon = scopeType === "document" ? FileText : Layers;

  const title =
    scopeType === "all" ? "All materials" : contextLabel;

  const subtitle =
    scopeType === "document"
      ? "Answers use only this PDF"
      : scopeType === "subject"
      ? "Answers use only this subject's PDFs"
      : "Answers use everything you've uploaded";

  return (
    <section aria-label="AI tutor" className={`panel flex flex-col overflow-hidden ${className}`}>
      <header className="flex shrink-0 items-center gap-3 border-b border-border py-3 pl-4 pr-3 sm:pl-6">
        <ScopeIcon size={22} className="shrink-0 text-brand-500" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold leading-tight">{title}</h2>
          <p className="truncate text-sm text-muted-foreground">{subtitle}</p>
        </div>

        {chatHistory.length > 0 && (
          <button
            type="button"
            onClick={handleNewChat}
            disabled={asking}
            className="flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-semibold text-foreground-soft transition-colors hover:bg-foreground/7 hover:text-foreground disabled:opacity-50"
          >
            <SquarePen size={16} />
            New chat
          </button>
        )}
      </header>

      <div
        ref={scrollRef}
        onWheel={stopFollowing}
        onTouchMove={stopFollowing}
        onPointerDown={(event) => event.target === event.currentTarget && stopFollowing()}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6 sm:px-6"
      >
        <div className="mx-auto flex min-h-full max-w-3xl flex-col gap-10">
          {!hasMaterial ? (
            <div className="m-auto flex flex-col items-center text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-marker text-ink shadow-[0_5px_0_var(--color-marker-edge)]">
                <FileText size={28} />
              </span>
              <p className="mt-6 font-display text-2xl font-bold">Upload a PDF to wake up your tutor</p>
              <p className="mt-2 max-w-sm text-foreground-soft">
                The AI answers only from your own material, so it needs something to read first.
              </p>
            </div>
          ) : chatHistory.length === 0 ? (
            <div className="my-auto">
              <p className="text-center font-display text-[1.6rem] font-extrabold leading-tight sm:text-4xl">What do you want to learn?</p>
              <p className="mt-2 text-center text-foreground-soft">
                Every answer shows the page it came from.
              </p>

              <div className="mt-5 grid grid-cols-1 gap-2.5 sm:mt-8 sm:grid-cols-2 sm:gap-3">
                {STARTERS.map((starter, index) => {
                  const Icon = starter.icon;

                  return (
                    <m.button
                      key={starter.text}
                      type="button"
                      onClick={() => handleAsk(starter.text)}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...BUBBLE_SPRING, delay: 0.05 * index }}
                      className="flex items-center gap-4 rounded-2xl border border-border px-4 py-3 text-left font-medium leading-snug transition-colors hover:border-brand-400 hover:bg-hover sm:min-h-22"
                    >
                      <Icon size={20} className="shrink-0 text-brand-500" />
                      {starter.text}
                    </m.button>
                  );
                })}
              </div>
            </div>
          ) : (
            chatHistory.map((entry) => (
              <article key={entry.id} data-entry className="space-y-6">
                <m.p
                  initial={{ opacity: 0, y: 16, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={BUBBLE_SPRING}
                  className={USER_BUBBLE}
                >
                  {entry.question}
                </m.p>

                <div className="flex gap-4">
                  <BotAvatar />

                  <div className="min-w-0 flex-1 pt-1.5" aria-busy={entry.streaming}>
                    {entry.streaming && !entry.answer && <Thinking sources={entry.sources} />}

                    <MarkdownContent
                      content={entry.answer}
                      className={`sm:text-[17px] ${entry.streaming ? "typing-cursor" : ""}`}
                    />

                    {entry.sources.length > 0 && (entry.answer || !entry.error) && (
                      <SourcePills sources={entry.sources} active={activeCitation} onOpen={setActiveCitation} />
                    )}

                    {entry.error && (
                      <div role="alert" className={`w-fit rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-rose-700 dark:text-rose-300 ${entry.answer ? "mt-5" : ""}`}>
                        <p className="font-medium">{entry.error}</p>
                        <button
                          type="button"
                          onClick={() => handleRetry(entry)}
                          disabled={asking}
                          className="mt-2 flex items-center gap-1.5 font-semibold underline underline-offset-4"
                        >
                          <RotateCcw size={15} />
                          Ask again
                        </button>
                      </div>
                    )}

                    {!entry.streaming && !entry.error && (
                      <div className="-ml-3 mt-3 flex items-center gap-1">
                        <CopyButton text={entry.answer} />
                        <BookmarkButton
                          saved={!!entry.savedId}
                          busy={entry.saving}
                          onToggle={() => handleToggleSave(entry)}
                        />
                      </div>
                    )}

                    {entry.saveError && (
                      <p role="alert" className="mt-1 text-sm text-rose-700 dark:text-rose-300">
                        {entry.saveError}
                      </p>
                    )}
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </div>

      {/* The text itself would be read out again with every new word */}
      <p role="status" className="sr-only">
        {asking ? "Writing an answer" : chatHistory.length > 0 ? "Answer finished" : ""}
      </p>

      <div className="shrink-0 px-3 pb-3 sm:px-6 sm:pb-4">
        <div className="mx-auto max-w-3xl">
          <div className="flex items-end gap-2 rounded-[1.75rem] border-2 border-border bg-surface p-1.5 transition focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-400/25">
            <textarea
              ref={inputRef}
              value={question}
              onChange={(event) =>
                setQuestion(event.target.value)
              }
              onKeyDown={handleQuestionKeyDown}
              disabled={!hasMaterial}
              rows={1}
              aria-label="Ask StudyPilot a question"
              placeholder={hasMaterial ? "Ask about your lectures..." : "Upload a PDF to start asking"}
              className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none bg-transparent px-4 py-2.5 text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-60"
            />

            <m.button
              type="button"
              onClick={() => (asking ? requestRef.current?.abort() : handleAsk())}
              disabled={!asking && (!hasMaterial || !question.trim())}
              whileTap={{ scale: 0.9 }}
              aria-label={asking ? "Stop answering" : "Send question"}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-colors hover:bg-primary-strong disabled:cursor-not-allowed disabled:bg-foreground/10 disabled:text-muted-foreground"
            >
              {asking ? (
                <Square size={15} fill="currentColor" />
              ) : (
                <ArrowUp size={20} strokeWidth={2.5} />
              )}
            </m.button>
          </div>

          <p className="mt-2.5 hidden items-center justify-center gap-1.5 text-xs text-muted-foreground lg:flex">
            <Kbd>/</Kbd> to type, <Kbd>Enter</Kbd> to send, <Kbd>Shift</Kbd><Kbd>Enter</Kbd> for a new line
          </p>
        </div>
      </div>

      <AnimatePresence>
        {activeCitation && visible && (
          <CitationViewer
            key="citation-viewer"
            citation={activeCitation}
            onClose={closeCitation}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

export default AiChatPanel;
