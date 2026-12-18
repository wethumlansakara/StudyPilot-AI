import { FileText, GraduationCap, Layers, ScrollText, Target } from "lucide-react";

import { plural } from "../components/ui/helpers";

// A subject is studied in five steps. Each one is "done" because of
// something the student actually did, never just by opening a page.
export const PASS_SCORE = 70;
export const KNOWN_CARDS_TARGET = 80;

const STAGE_INFO = {
  lectures: {
    label: "Lectures",
    icon: FileText,
    tab: "documents",
    nextTitle: "Add your first lecture",
    nextText: "Upload a PDF. Everything else on this path is built from it.",
    cta: "Upload a PDF",
  },
  summary: {
    label: "Summary",
    icon: ScrollText,
    tab: "summaries",
    nextTitle: "Get the big picture",
    nextText: "Read a short summary before you go into the detail.",
    cta: "Make a summary",
  },
  cards: {
    label: "Flashcards",
    icon: Layers,
    tab: "flashcards",
    nextTitle: "Learn the key facts",
    nextText: `Work through the cards until you know ${KNOWN_CARDS_TARGET}% of them.`,
    cta: "Open flashcards",
  },
  quiz: {
    label: "Quiz",
    icon: Target,
    tab: "quizzes",
    nextTitle: "Test yourself",
    nextText: `Score ${PASS_SCORE}% or more on a practice quiz.`,
    cta: "Go to quizzes",
  },
  exam: {
    label: "Exam",
    icon: GraduationCap,
    tab: "quizzes",
    nextTitle: "Sit the practice exam",
    nextText: `Fifteen questions across the subject. Aim for ${PASS_SCORE}%.`,
    cta: "Go to the exam",
  },
};

function bestScore(quizzes) {
  const scores = quizzes
    .map((quiz) => quiz.best_score_percent)
    .filter((score) => score !== null && score !== undefined)
    .map(Number);

  return scores.length ? Math.max(...scores) : null;
}

export function buildStudyPath({ documents = [], summaries = [], decks = [], quizzes = [] }) {
  const totalCards = decks.reduce((sum, deck) => sum + (Number(deck.total_cards) || 0), 0);
  const knownCards = decks.reduce((sum, deck) => sum + (Number(deck.known_cards) || 0), 0);
  const quizBest = bestScore(quizzes.filter((quiz) => !quiz.is_exam));
  const examBest = bestScore(quizzes.filter((quiz) => quiz.is_exam));

  const state = {
    lectures: {
      done: documents.length > 0,
      detail: documents.length ? plural(documents.length, "PDF") : "None yet",
    },
    summary: {
      done: summaries.length > 0,
      detail: summaries.length ? `${summaries.length} saved` : "None yet",
    },
    cards: {
      done: totalCards > 0 && (knownCards / totalCards) * 100 >= KNOWN_CARDS_TARGET,
      detail: totalCards ? `${knownCards} of ${totalCards} known` : "No deck yet",
    },
    quiz: {
      done: quizBest !== null && quizBest >= PASS_SCORE,
      detail: quizBest !== null ? `Best ${Math.round(quizBest)}%` : "Not taken",
    },
    exam: {
      done: examBest !== null && examBest >= PASS_SCORE,
      detail: examBest !== null ? `Best ${Math.round(examBest)}%` : "Not taken",
    },
  };

  const stages = Object.keys(STAGE_INFO).map((key) => ({ key, ...STAGE_INFO[key], ...state[key] }));
  const doneCount = stages.filter((stage) => stage.done).length;

  return {
    stages,
    doneCount,
    next: stages.find((stage) => !stage.done) || null,
  };
}

export function stageUrl(subjectId, stage) {
  return `/subjects/${subjectId}?tab=${stage.tab}`;
}
