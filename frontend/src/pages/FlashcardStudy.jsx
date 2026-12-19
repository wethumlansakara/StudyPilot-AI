import { useCallback, useEffect, useReducer, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { CalendarClock, RefreshCcw, RotateCcw, Shuffle } from "lucide-react";

import { getFlashcardDeck } from "../api/api";
import { cachedItem, cachedList } from "../api/queries";
import CardSession from "../components/cards/CardSession";
import MarkAlerts from "../components/cards/MarkAlerts";
import PageBody from "../components/PageBody";
import FocusHeader from "../components/shell/FocusHeader";
import Alert from "../components/ui/Alert";
import TactileButton from "../components/ui/TactileButton";
import { DeckSkeleton, Loading } from "../components/ui/Skeletons";
import { formatUpcoming, plural } from "../components/ui/helpers";
import { dueIndices, inOrder, shuffled } from "../lib/cardOrder";
import { useCardMarks } from "../lib/useCardMarks";

function FlashcardStudy() {
  const navigate = useNavigate();
  const { subjectId, deckId } = useParams();

  const [deck, setDeck] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloads, reload] = useReducer((count) => count + 1, 0);
  const [error, setError] = useState("");

  const setCards = useCallback(
    (change) => setDeck((current) => ({ ...current, cards: change(current.cards) })),
    []
  );
  const marks = useCardMarks(setCards);

  useEffect(() => {
    async function loadDeck() {
      try {
        setError("");

        const data = await getFlashcardDeck(deckId);

        setDeck({ ...data.deck, cards: data.deck.cards || [] });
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
  }, [deckId, reloads]);

  const cards = deck?.cards || [];
  const knownCount = cards.filter((card) => card.is_known).length;
  const dueCount = cards.filter((card) => card.is_due).length;
  const nextReview = cards
    .map((card) => card.next_review_at)
    .filter(Boolean)
    .sort((a, b) => new Date(a) - new Date(b))[0];

  // Waiting in other decks, so finishing this one can lead on
  const dueElsewhere = cachedList("decks")
    .filter((item) => String(item.id) !== deckId)
    .reduce((sum, item) => sum + Number(item.due_cards || 0), 0);

  function renderIntro({ total, start }) {
    if (dueCount === cards.length) {
      return null;
    }

    return (
      <p className="mt-4 text-foreground-soft">
        {dueCount === 0 ? (
          <>Nothing is due today. The next review is {formatUpcoming(nextReview)}, so this is extra practice.</>
        ) : total === dueCount ? (
          <>
            Just the {plural(dueCount, "card")} due today.{" "}
            <button
              type="button"
              onClick={() => start(inOrder(cards.length))}
              className="font-semibold text-brand-500 underline-offset-4 hover:underline"
            >
              Study all {cards.length} instead
            </button>
          </>
        ) : null}
      </p>
    );
  }

  function renderDone({ learning, start }) {
    const nothingLeft = dueCount === 0 && learning.length === 0;

    return (
      <>
        <p className="mt-8 text-foreground-soft">
          {dueCount > 0
            ? `${plural(dueCount, "card")} still due today.`
            : nextReview && `You're done with this deck for today. The next review is ${formatUpcoming(nextReview)}.`}
        </p>

        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
          {dueCount > 0 && (
            <TactileButton icon={CalendarClock} onClick={() => start(dueIndices(cards))}>
              Review {dueCount} due
            </TactileButton>
          )}

          {learning.length > 0 && (
            <TactileButton variant="warning" icon={RefreshCcw} onClick={() => start(learning)}>
              Review {learning.length} still learning
            </TactileButton>
          )}

          {dueElsewhere > 0 && (
            <TactileButton
              variant={nothingLeft ? "primary" : "secondary"}
              icon={CalendarClock}
              onClick={() => navigate("/review", { viewTransition: true })}
            >
              Review {dueElsewhere} due in other decks
            </TactileButton>
          )}

          <TactileButton
            variant={nothingLeft && dueElsewhere === 0 ? "primary" : "secondary"}
            icon={Shuffle}
            onClick={() => start(shuffled(inOrder(cards.length)))}
          >
            Shuffle & replay
          </TactileButton>

          <TactileButton variant="secondary" icon={RotateCcw} onClick={() => start(inOrder(cards.length))}>
            Replay in order
          </TactileButton>
        </div>

        <button
          type="button"
          onClick={() => navigate(`/subjects/${subjectId}`, { viewTransition: true })}
          className="mt-7 font-semibold text-foreground-soft underline-offset-4 hover:text-foreground hover:underline"
        >
          Back to subject
        </button>
      </>
    );
  }

  // The list it was opened from knows the title before the deck has loaded
  const title = deck?.title || cachedItem("decks", deckId)?.title || "Flashcards";

  return (
    <div className="workspace isolate min-h-dvh overflow-x-clip text-foreground">
      <FocusHeader
        backTo={`/subjects/${subjectId}?tab=flashcards`}
        backLabel="Back to subject"
        title={title}
      />

      <PageBody width="max-w-3xl">
        {loading ? (
          <Loading label="Loading the cards">
            <DeckSkeleton />
          </Loading>
        ) : !deck ? (
          <Alert
            onRetry={() => {
              setLoading(true);
              reload();
            }}
          >
            {error}
          </Alert>
        ) : cards.length === 0 ? (
          <div className="py-12 text-lg text-foreground-soft">
            This deck has no cards.
          </div>
        ) : (
          <CardSession
            cards={cards}
            // Today's queue, or the whole deck if nothing is due
            firstOrder={() => (dueCount > 0 ? dueIndices(cards) : inOrder(cards.length))}
            onMark={marks.mark}
            status={
              <>
                {dueCount > 0 && (
                  <span className="flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-sm font-bold text-white">
                    <CalendarClock size={15} />
                    {dueCount} due today
                  </span>
                )}

                <span className="font-semibold text-emerald-800 dark:text-emerald-400">
                  {knownCount}/{cards.length} known
                </span>
              </>
            }
            notices={<MarkAlerts marks={marks} />}
            intro={renderIntro}
            figure={{ label: "Known in deck", value: `${knownCount}/${cards.length}` }}
          >
            {renderDone}
          </CardSession>
        )}
      </PageBody>
    </div>
  );
}

export default FlashcardStudy;
