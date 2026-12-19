import { useState } from "react";

import { updateFlashcardStatus } from "../api/api";
import { refreshStudyData } from "../api/queries";
import { ConnectionError } from "./network";

// Saves "Got it" and "Still learning" in the background, so studying never
// waits. An answer is rolled back if it fails, and kept to try again if that
// was the connection. `setCards` updates the page's own list of cards.
export function useCardMarks(setCards) {
  const [error, setError] = useState("");
  // Answers the backend never got, as { card, isKnown }
  const [unsaved, setUnsaved] = useState([]);

  function mark(card, isKnown) {
    const updateCard = (changes) =>
      setCards((current) => current.map((item) => (item.id === card.id ? { ...item, ...changes } : item)));
    // A newer answer for a card replaces the one waiting to be sent
    const others = (waiting) => waiting.filter((item) => item.card.id !== card.id);

    setError("");
    setUnsaved(others);
    updateCard({ is_known: isKnown, is_due: false });

    updateFlashcardStatus(card.deck_id, card.id, isKnown)
      .then((data) => {
        // Now with its next review date
        updateCard(data.card);
        refreshStudyData();
      })
      .catch((err) => {
        updateCard({ is_known: card.is_known, is_due: card.is_due });

        if (err instanceof ConnectionError) {
          setUnsaved((waiting) => [...others(waiting), { card, isKnown }]);
          return;
        }

        setError(err.message || "Could not save your answer for a card. Please try it again.");
      });
  }

  return {
    mark,
    error,
    unsaved,
    retry: () => unsaved.forEach(({ card, isKnown }) => mark(card, isKnown)),
  };
}
