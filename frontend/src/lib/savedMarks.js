// Whether each saved question was known the last time it was tested, kept in
// this browser: { [id]: true | false }
const KEY = "saved_question_marks";

export function readSavedMarks() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

export function markSaved(id, isKnown) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readSavedMarks(), [id]: isKnown }));
  } catch {
    // Storage is full or blocked: the next test just won't start with these
  }
}
