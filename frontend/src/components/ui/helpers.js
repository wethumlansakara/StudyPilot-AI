// Plain helpers shared by the UI components. Kept out of the .jsx
// files so those only export components (needed for Fast Refresh).

// Fill and text colours for each scoreTone()
export const TONE_BAR = {
  great: "bg-emerald-500",
  okay: "bg-amber-400",
  low: "bg-rose-500",
  none: "bg-primary",
};

export const TONE_TEXT = {
  great: "text-emerald-800 dark:text-emerald-400",
  okay: "text-amber-800 dark:text-amber-400",
  low: "text-rose-700 dark:text-rose-400",
  none: "text-muted-foreground",
};

// "great" | "okay" | "low" | "none" for a 0-100 score
export function scoreTone(value) {
  if (value === null || value === undefined) return "none";
  if (value >= 70) return "great";
  if (value >= 40) return "okay";
  return "low";
}

// "1 page", "3 pages"
export function plural(count, word) {
  const value = Number(count) || 0;

  return `${value} ${word}${value === 1 ? "" : "s"}`;
}

// Colour-coded accents for subjects, picked by id so a subject keeps
// the same colour on every page. `solid` is the darker one that white text
// can be read on. Full class strings so Tailwind can see them.
const SUBJECT_ACCENTS = [
  { dot: "bg-blue-500", hex: "#3b82f6", solid: "#2257f0", text: "text-blue-700 dark:text-blue-300" },
  { dot: "bg-cyan-500", hex: "#06b6d4", solid: "#0e7490", text: "text-cyan-700 dark:text-cyan-300" },
  { dot: "bg-emerald-500", hex: "#10b981", solid: "#047857", text: "text-emerald-700 dark:text-emerald-300" },
  { dot: "bg-amber-500", hex: "#f59e0b", solid: "#b45309", text: "text-amber-700 dark:text-amber-300" },
  { dot: "bg-orange-500", hex: "#f97316", solid: "#c2410c", text: "text-orange-700 dark:text-orange-300" },
  { dot: "bg-rose-500", hex: "#f43f5e", solid: "#be123c", text: "text-rose-700 dark:text-rose-300" },
];

export function subjectAccent(subjectId) {
  const index = Math.abs(Number(subjectId) || 0) % SUBJECT_ACCENTS.length;

  return SUBJECT_ACCENTS[index];
}

// Put this on an element and the glow, learning path and active tab inside
// it take the subject's colour instead of blue
export function subjectStyle(subjectId) {
  const { hex, solid } = subjectAccent(subjectId);

  return { "--accent": hex, "--accent-solid": solid };
}

// "Computer Networks" -> "CN"
export function initials(name) {
  const words = (name || "").trim().split(/\s+/).filter(Boolean);

  return words.slice(0, 2).map((word) => word[0].toUpperCase()).join("");
}

// "Dec 18, 2026", or "Dec 18" with `short`
export function formatDate(value, short = false) {
  if (!value) {
    return "";
  }

  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: short ? undefined : "numeric",
  });
}

// "today", "tomorrow", "in 6 days", or a date when it's further off
export function formatUpcoming(value) {
  const midnight = (date) => new Date(date).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(value) - midnight(new Date())) / 86_400_000);

  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return days < 14 ? `in ${days} days` : `on ${formatDate(value, true)}`;
}

// True when a keystroke is going into a text field or an open dialog, so
// the page's keyboard shortcuts must not hijack it.
export function isTypingTarget(target) {
  const tag = target?.tagName;

  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    Boolean(target?.isContentEditable) ||
    Boolean(target?.closest?.('[aria-modal="true"]'))
  );
}
