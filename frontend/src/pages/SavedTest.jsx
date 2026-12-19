import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bookmark, RefreshCcw, Shuffle } from "lucide-react";

import { useSavedQuestions } from "../api/queries";
import CardSession from "../components/cards/CardSession";
import EmptyState from "../components/EmptyState";
import PageBody from "../components/PageBody";
import FocusHeader from "../components/shell/FocusHeader";
import Alert from "../components/ui/Alert";
import TactileButton from "../components/ui/TactileButton";
import { DeckSkeleton, Loading } from "../components/ui/Skeletons";
import { inOrder, shuffled } from "../lib/cardOrder";
import { withoutCitations } from "../lib/citations";
import { markSaved, readSavedMarks } from "../lib/savedMarks";

// Saved questions as flip cards. The Saved page sends the ids of the ones its
// filters show; without them it's every question.
function SavedTest() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { data: items, isLoadingError, error, refetch } = useSavedQuestions();
  const [marks] = useState(readSavedMarks);

  const cards = items
    ?.filter((item) => !state?.ids || state.ids.includes(item.id))
    .map((item) => ({ id: item.id, question: item.question, answer: withoutCitations(item.answer), source: item.subject_name }));

  // The ones missed last time, then new ones, then the ones already known
  function firstOrder() {
    const rank = (index) => ({ false: 0, true: 2 })[marks[cards[index].id]] ?? 1;

    return shuffled(inOrder(cards.length)).sort((a, b) => rank(a) - rank(b));
  }

  const goBack = () => navigate("/saved-questions", { viewTransition: true });

  function renderDone({ learning, start }) {
    return (
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
        {learning.length > 0 && (
          <TactileButton variant="warning" icon={RefreshCcw} onClick={() => start(learning)}>
            Review {learning.length} still learning
          </TactileButton>
        )}
        <TactileButton
          variant={learning.length > 0 ? "secondary" : "primary"}
          icon={Shuffle}
          onClick={() => start(shuffled(inOrder(cards.length)))}
        >
          Shuffle & replay
        </TactileButton>
        <TactileButton variant="secondary" onClick={goBack}>
          Back to Saved
        </TactileButton>
      </div>
    );
  }

  return (
    <div className="workspace isolate min-h-dvh overflow-x-clip text-foreground">
      <FocusHeader backTo="/saved-questions" backLabel="Back to Saved" title="Test me" />

      <PageBody width="max-w-3xl">
        {isLoadingError ? (
          <Alert onRetry={refetch}>{error.message || "Could not load saved questions."}</Alert>
        ) : !cards ? (
          <Loading label="Loading your saved questions">
            <DeckSkeleton />
          </Loading>
        ) : cards.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="Nothing to test yet"
            description="Save an AI answer or a quiz question first."
            actionLabel="Back to Saved"
            onAction={goBack}
          />
        ) : (
          <CardSession cards={cards} firstOrder={firstOrder} onMark={(card, isKnown) => markSaved(card.id, isKnown)}>
            {renderDone}
          </CardSession>
        )}
      </PageBody>
    </div>
  );
}

export default SavedTest;
