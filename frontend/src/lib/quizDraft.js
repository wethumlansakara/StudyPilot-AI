// Answers to an unfinished quiz, kept in this browser so a reload, the
// Back button or an expired session doesn't lose them.
const keyOf = (quizId) => `quiz_draft_${quizId}`;

// { answers, current, flagged } for this quiz, or null if there's nothing to
// restore. A timed exam's draft only counts for the sitting it was made in.
export function loadQuizDraft(quiz) {
  try {
    const draft = JSON.parse(localStorage.getItem(keyOf(quiz.id)));

    const answers = Object.fromEntries(
      quiz.questions
        .map((question) => [question.id, draft?.answers?.[question.id]])
        .filter(([, answer]) => typeof answer === "string" && answer.trim())
    );

    const flagged = quiz.questions
      .map((question) => question.id)
      .filter((id) => draft?.flagged?.includes(id));

    if (
      (Object.keys(answers).length === 0 && flagged.length === 0) ||
      (draft.startedAt ?? null) !== (quiz.started_at ?? null)
    ) {
      return null;
    }

    const isQuestion = Number.isInteger(draft.current) && draft.current in quiz.questions;

    return { answers, current: isQuestion ? draft.current : 0, flagged };
  } catch {
    return null;
  }
}

export function saveQuizDraft(quizId, draft) {
  try {
    localStorage.setItem(keyOf(quizId), JSON.stringify(draft));
  } catch {
    // Storage is full or blocked: the quiz still works without a draft
  }
}

export function clearQuizDraft(quizId) {
  localStorage.removeItem(keyOf(quizId));
}
