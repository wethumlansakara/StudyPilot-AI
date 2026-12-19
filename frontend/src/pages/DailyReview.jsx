import { useEffect, useReducer, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarClock, RefreshCcw } from "lucide-react";

import { getFlashcardDeck, getFlashcardDecks } from "../api/api";
import CardSession from "../components/cards/CardSession";
import MarkAlerts from "../components/cards/MarkAlerts";
import EmptyState from "../components/EmptyState";
import PageBody from "../components/PageBody";
import FocusHeader from "../components/shell/FocusHeader";
import Alert from "../components/ui/Alert";
import TactileButton from "../components/ui/TactileButton";
import { DeckSkeleton, Loading } from "../components/ui/Skeletons";
import { formatUpcoming, plural } from "../components/ui/helpers";
import { dueIndices, shuffled } from "../lib/cardOrder";
import { useCardMarks } from "../lib/useCardMarks";

// Enough for one sitting. The rest are offered at the end.
const SITTING = 30;

// Every card that is due today, from all decks at once and mixed, which is
// also what makes them stick
function DailyReview() {
  const navigate = useNavigate();

  const [cards, setCards] = useState(null);
  const [nextReview, setNextReview] = useState(null);
  const [reloads, reload] = useReducer((count) => count + 1, 0);
  const [error, setError] = useState("");
  const marks = useCardMarks(setCards);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setError("");

        const { decks } = await getFlashcardDecks();
        const due = decks.filter((deck) => Number(deck.due_cards) > 0);
        const loaded = await Promise.all(due.map((deck) => getFlashcardDeck(deck.id)));

        if (cancelled) {
          return;
        }

        setNextReview(
          decks
            .map((deck) => deck.next_review_at)
            .filter(Boolean)
            .sort((a, b) => new Date(a) - new Date(b))[0] || null
        );
        setCards(
          shuffled(
            loaded.flatMap(({ deck }) =>
              deck.cards.filter((card) => card.is_due).map((card) => ({ ...card, source: deck.title }))
            )
          )
        );
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Could not load today's cards.");
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [reloads]);

  const dueCount = cards?.filter((card) => card.is_due).length || 0;
  const goHome = () => navigate("/dashboard", { viewTransition: true });

  function renderDone({ learning, start }) {
    return (
      <>
        <p className="mt-8 text-foreground-soft">
          {dueCount > 0 ? `${plural(dueCount, "card")} still due today.` : "That's everything for today."}
        </p>

        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
          {dueCount > 0 && (
            <TactileButton icon={CalendarClock} onClick={() => start(dueIndices(cards).slice(0, SITTING))}>
              Review {Math.min(dueCount, SITTING)} more
            </TactileButton>
          )}

          {learning.length > 0 && (
            <TactileButton variant="warning" icon={RefreshCcw} onClick={() => start(learning)}>
              Review {learning.length} still learning
            </TactileButton>
          )}

          <TactileButton variant={dueCount > 0 || learning.length > 0 ? "secondary" : "primary"} onClick={goHome}>
            Finish
          </TactileButton>
        </div>
      </>
    );
  }

  return (
    <div className="workspace isolate min-h-dvh overflow-x-clip text-foreground">
      <FocusHeader backTo="/dashboard" backLabel="Back to Home" title="Daily review" />

      <PageBody width="max-w-3xl">
        {error ? (
          <Alert onRetry={reload}>{error}</Alert>
        ) : !cards ? (
          <Loading label="Loading today's cards">
            <DeckSkeleton />
          </Loading>
        ) : cards.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="Nothing due today"
            description={
              nextReview
                ? `You're all caught up. The next review is ${formatUpcoming(nextReview)}.`
                : "Make flashcards from a lecture, and the ones to review will be collected here each day."
            }
            actionLabel="Back to Home"
            onAction={goHome}
          />
        ) : (
          <CardSession
            cards={cards}
            firstOrder={() => dueIndices(cards).slice(0, SITTING)}
            onMark={marks.mark}
            status={
              dueCount > 0 && (
                <span className="flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-sm font-bold text-white">
                  <CalendarClock size={15} />
                  {dueCount} due today
                </span>
              )
            }
            notices={<MarkAlerts marks={marks} />}
          >
            {renderDone}
          </CardSession>
        )}
      </PageBody>
    </div>
  );
}

export default DailyReview;
