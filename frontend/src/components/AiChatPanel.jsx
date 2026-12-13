import { useCallback, useEffect, useRef, useState } from "react";
import { FileText } from "lucide-react";

import {
  askStudyPilot,
  deleteSavedQuestion,
  saveQuestion,
} from "../api/api";
import MarkdownContent from "./MarkdownContent";
import BookmarkButton from "./BookmarkButton";
import CitationViewer from "./CitationViewer";

function AiChatPanel({
  scopeType = "subject",
  scopeId = null,
  contextLabel = "",
  hasMaterial,
  // Subject to file bookmarks under. Defaults to the scope itself
  // when chatting about a whole subject.
  subjectId = null,
}) {
  const [chatHistory, setChatHistory] = useState([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);

  const chatEndRef = useRef(null);

  // Citation currently open in the side-by-side source viewer
  const [activeCitation, setActiveCitation] = useState(null);

  const closeCitation = useCallback(() => {
    setActiveCitation(null);
  }, []);

  const bookmarkSubjectId =
    subjectId ?? (scopeType === "subject" ? scopeId : null);

  // Start a fresh conversation whenever the scope (document/
  // subject/all) changes, so answers never mix contexts.
  useEffect(() => {
    setChatHistory([]);
    setActiveCitation(null);
  }, [scopeType, scopeId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [chatHistory, asking]);

  async function handleAsk() {
    const trimmedQuestion = question.trim();

    if (!trimmedQuestion || asking) {
      return;
    }

    setQuestion("");
    setAsking(true);

    try {
      const result = await askStudyPilot(
        trimmedQuestion,
        {
          subjectId: scopeType === "subject" ? scopeId : null,
          documentId: scopeType === "document" ? scopeId : null,
        }
      );

      setChatHistory((current) => [
        ...current,
        {
          id: `${Date.now()}-${current.length}`,
          question: trimmedQuestion,
          answer: result.answer,
          sources: result.sources || [],
        },
      ]);
    } catch (err) {
      setChatHistory((current) => [
        ...current,
        {
          id: `${Date.now()}-${current.length}`,
          question: trimmedQuestion,
          answer: "",
          error:
            err.message ||
            "Could not get an AI answer.",
        },
      ]);
    } finally {
      setAsking(false);
    }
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

  const title =
    scopeType === "document"
      ? `📄 ${contextLabel}`
      : scopeType === "subject"
      ? contextLabel
      : "All Materials";

  const subtitle =
    scopeType === "document"
      ? "Answers will use only this document."
      : scopeType === "subject"
      ? "Answers will use only the uploaded material from this subject."
      : "Answers will use anything you've uploaded, across every subject.";

  return (
    <section className="rounded-2xl border border-border bg-surface p-6">

      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-indigo-500">
          StudyPilot AI
        </p>

        <h3 className="mt-2 truncate text-xl font-bold text-foreground">
          {title}
        </h3>

        <p className="mt-2 text-sm text-muted-foreground">
          {subtitle}
        </p>
      </div>

      <div className="mt-6 max-h-96 space-y-4 overflow-y-auto rounded-xl border border-border bg-surface-muted/50 p-5">

        {!hasMaterial ? (
          <div>
            <p className="text-sm text-foreground-soft">
              AI becomes available after you upload study material.
            </p>

            <p className="mt-2 text-sm text-foreground">
              Example: Explain the main concepts from my lecture.
            </p>
          </div>
        ) : chatHistory.length === 0 ? (
          <div>
            <p className="text-sm text-foreground-soft">
              Ask a question about this material.
            </p>

            <p className="mt-2 text-sm text-foreground">
              Example: Explain the main concepts from my lecture.
            </p>
          </div>
        ) : (
          chatHistory.map((entry) => (
            <div key={entry.id} className="space-y-2">

              <div className="ml-auto max-w-[85%] rounded-xl rounded-br-sm bg-indigo-600 px-4 py-2.5 text-sm text-white">
                {entry.question}
              </div>

              {entry.error ? (
                <div className="mr-auto max-w-[85%] rounded-xl rounded-bl-sm border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-400">
                  {entry.error}
                </div>
              ) : (
                <div className="mr-auto max-w-[85%] rounded-xl rounded-bl-sm border border-border bg-surface px-4 py-3">

                  <MarkdownContent content={entry.answer} />

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">

                    <div className="flex flex-wrap gap-2">
                      {entry.sources?.map((source, index) => {
                        const isActive =
                          activeCitation?.document_id === source.document_id &&
                          activeCitation?.page === source.page;

                        return (
                          <button
                            key={`${entry.id}-${index}`}
                            type="button"
                            onClick={() => setActiveCitation(source)}
                            disabled={!source.document_id}
                            aria-pressed={isActive}
                            title={`Open ${source.filename} at page ${source.page}`}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition disabled:cursor-default ${
                              isActive
                                ? "border-indigo-500 bg-indigo-500/10 text-indigo-500"
                                : "border-border bg-surface-muted text-muted-foreground hover:border-indigo-500/50 hover:text-indigo-500"
                            }`}
                          >
                            <FileText size={12} />
                            {source.filename} · p. {source.page}
                          </button>
                        );
                      })}
                    </div>

                    <BookmarkButton
                      saved={!!entry.savedId}
                      busy={entry.saving}
                      onToggle={() => handleToggleSave(entry)}
                    />

                  </div>

                  {entry.saveError && (
                    <p className="mt-2 text-xs text-red-400">
                      {entry.saveError}
                    </p>
                  )}

                </div>
              )}

            </div>
          ))
        )}

        {asking && (
          <div className="mr-auto max-w-[85%] rounded-xl rounded-bl-sm border border-border bg-surface px-4 py-2.5 text-sm text-muted-foreground">
            Thinking...
          </div>
        )}

        <div ref={chatEndRef} />

      </div>

      <textarea
        value={question}
        onChange={(event) =>
          setQuestion(event.target.value)
        }
        onKeyDown={handleQuestionKeyDown}
        disabled={!hasMaterial || asking}
        rows={3}
        placeholder="Ask StudyPilot a question..."
        className="mt-5 w-full resize-none rounded-xl border border-border bg-page px-4 py-3 text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-60"
      />

      <button
        type="button"
        onClick={handleAsk}
        disabled={
          !hasMaterial ||
          asking ||
          !question.trim()
        }
        className="mt-4 w-full rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {asking ? "Thinking..." : "Ask StudyPilot"}
      </button>

      {activeCitation && (
        <CitationViewer
          key={`${activeCitation.document_id}:${activeCitation.page}`}
          citation={activeCitation}
          onClose={closeCitation}
        />
      )}

    </section>
  );
}

export default AiChatPanel;
