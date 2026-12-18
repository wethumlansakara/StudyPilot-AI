import { initials, subjectAccent } from "./helpers";

// A subject's initials on its colour. It glides from a subject's card to
// the subject's own page, so only one per subject may be on screen.
function SubjectBadge({ subject, className = "h-13 w-13 text-lg" }) {
  const accent = subjectAccent(subject.id);

  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-2xl font-display font-extrabold ${accent.text} ${className}`}
      style={{
        backgroundColor: `color-mix(in srgb, ${accent.hex} 20%, var(--color-surface))`,
        viewTransitionName: `subject-${subject.id}`,
      }}
    >
      {initials(subject.name)}
    </span>
  );
}

export default SubjectBadge;
