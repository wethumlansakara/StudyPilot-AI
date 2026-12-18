// The learning path at a glance: one segment per step.
function PathBar({ path, className = "" }) {
  return (
    <div
      role="img"
      aria-label={`${path.doneCount} of ${path.stages.length} steps done`}
      className={`flex gap-1 ${className}`}
    >
      {path.stages.map((stage) => (
        <span
          key={stage.key}
          className={`h-2.5 flex-1 rounded-full ${
            stage.done ? "bg-subject" : stage.key === path.next?.key ? "bg-marker" : "bg-step"
          }`}
        />
      ))}
    </div>
  );
}

export default PathBar;
