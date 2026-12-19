// The order cards are studied in, as a list of their places in the deck

export function inOrder(count) {
  return Array.from({ length: count }, (_, index) => index);
}

// Where the cards to review today are in the deck
export function dueIndices(cards) {
  return inOrder(cards.length).filter((index) => cards[index].is_due);
}

export function shuffled(items) {
  const copy = [...items];

  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  return copy;
}
