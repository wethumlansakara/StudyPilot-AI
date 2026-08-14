import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ChevronLeft } from "lucide-react";

import { getFlashcardDeck, updateFlashcardStatus } from "../api/api";
import Navbar from "../components/Navbar";
import MarkdownContent from "../components/MarkdownContent";

function FlashcardStudy() {
  const navigate = useNavigate();
  const { subjectId, deckId } = useParams();

  const [deck, setDeck] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadDeck() {
      try {
        setError("");

        const data = await getFlashcardDeck(deckId);

        setDeck(data.deck);
      } catch (err) {
        setError(
          err.message ||
            "Could not load flashcard deck."
        );
      } finally {
        setLoading(false);
      }
    }

    loadDeck();
  }, [deckId]);

  const cards = deck?.cards || [];
  const currentCard = cards[currentIndex];
  const knownCount = cards.filter((card) => card.is_known).length;

  function goTo(index) {
    if (index < 0 || index >= cards.length) {
      return;
    }

    setCurrentIndex(index);
    setFlipped(false);
  }

  async function handleMark(isKnown) {
    if (!currentCard) {
      return;
    }

    try {
      setUpdating(true);
      setError("");

      const result = await updateFlashcardStatus(
        deckId,
        currentCard.id,
        isKnown
      );

      setDeck((current) => ({
        ...current,
        cards: current.cards.map((card) =>
          card.id === result.card.id
            ? result.card
            : card
        ),
      }));

      if (currentIndex < cards.length - 1) {
        goTo(currentIndex + 1);
      }
    } catch (err) {
      setError(
        err.message ||
          "Could not update flashcard."
      );
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div className="min-h-screen bg-page text-foreground">
      <Navbar />

      {/* Main */}
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">

        {loading ? (
          <p className="text-foreground-soft">
            Loading flashcards...
          </p>
        ) : error && !deck ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-400">
            {error}
          </div>
        ) : cards.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface px-5 py-8 text-center text-foreground-soft">
            This deck has no cards.
          </div>
        ) : (
          <>

            <button
              type="button"
              onClick={() => navigate(`/subjects/${subjectId}`)}
              className="mb-6 flex items-center gap-1 text-sm font-medium text-foreground-soft transition hover:text-foreground"
            >
              <ChevronLeft size={16} />
              Back to Subject
            </button>

            <p className="text-sm font-semibold uppercase tracking-widest text-indigo-500">
              Flashcards
            </p>

            <h2 className="mt-2 text-3xl font-bold">
              {deck.title}
            </h2>

            <div className="mt-3 flex items-center gap-4 text-sm text-foreground-soft">
              <span>
                Card {currentIndex + 1} of {cards.length}
              </span>

              <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 font-semibold text-emerald-500">
                {knownCount}/{cards.length} known
              </span>
            </div>

            {error && (
              <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                {error}
              </div>
            )}

            {/* Card */}
            <button
              type="button"
              onClick={() => setFlipped((current) => !current)}
              className={`mt-8 flex min-h-64 w-full flex-col items-center justify-center rounded-2xl border p-8 text-center transition ${
                currentCard.is_known
                  ? "border-emerald-500/40 bg-emerald-500/5"
                  : "border-border bg-surface"
              }`}
            >
              <span className="text-xs font-semibold uppercase tracking-widest text-indigo-500">
                {flipped ? "Answer" : "Question"}
              </span>

              <div className="mt-4 max-w-lg [&_p]:text-lg [&_p]:font-medium [&_p]:leading-snug [&_p]:text-foreground">
                <MarkdownContent
                  content={flipped ? currentCard.answer : currentCard.question}
                />
              </div>

              <span className="mt-6 text-xs text-muted-foreground">
                Click the card to {flipped ? "hide" : "reveal"} the answer
              </span>
            </button>

            {/* Navigation */}
            <div className="mt-5 flex items-center justify-between gap-3">

              <button
                type="button"
                onClick={() => goTo(currentIndex - 1)}
                disabled={currentIndex === 0}
                className="rounded-lg border border-border px-4 py-2 text-sm text-foreground-soft transition hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>

              <div className="flex gap-2">

                <button
                  type="button"
                  onClick={() => handleMark(false)}
                  disabled={updating}
                  className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-semibold text-amber-500 transition hover:bg-amber-500/20 disabled:opacity-50"
                >
                  Still learning
                </button>

                <button
                  type="button"
                  onClick={() => handleMark(true)}
                  disabled={updating}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-500 transition hover:bg-emerald-500/20 disabled:opacity-50"
                >
                  Got it
                </button>

              </div>

              <button
                type="button"
                onClick={() => goTo(currentIndex + 1)}
                disabled={currentIndex === cards.length - 1}
                className="rounded-lg border border-border px-4 py-2 text-sm text-foreground-soft transition hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>

            </div>

          </>
        )}

      </main>
    </div>
  );
}

export default FlashcardStudy;
