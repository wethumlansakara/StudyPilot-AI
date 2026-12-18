import TactileButton from "./ui/TactileButton";

// The one thing to do next in a subject, right under its path
function NextStep({ path, onGo, className = "" }) {
  const { next, stages } = path;

  return (
    <div
      className={`lit-band flex flex-col gap-5 py-7 sm:flex-row sm:items-center sm:justify-between sm:py-8 ${className}`}
    >
      <div>
        <h2 className="text-2xl font-bold sm:text-3xl">{next ? next.nextTitle : "Path complete"}</h2>
        <p className="mt-1 max-w-lg text-foreground-soft">
          {next
            ? next.nextText
            : "You've passed the exam for this subject. Sit it again before the real one to stay sharp."}
        </p>
      </div>

      <TactileButton
        variant="accent"
        size="lg"
        onClick={() => onGo(next || stages[stages.length - 1])}
        className="shrink-0"
      >
        {next ? next.cta : "Open the exam"}
      </TactileButton>
    </div>
  );
}

export default NextStep;
