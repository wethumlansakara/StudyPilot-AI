import { Compass } from "lucide-react";

function Logo({ onBlue = false }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-marker text-ink">
        <Compass size={20} strokeWidth={2.4} />
      </span>

      <span className={`logo-word font-display text-xl font-bold tracking-tight ${onBlue ? "text-white" : "text-foreground"}`}>
        StudyPilot
      </span>
    </span>
  );
}

export default Logo;
