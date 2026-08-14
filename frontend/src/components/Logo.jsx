import { Compass } from "lucide-react";

function Logo({ showText = true, size = "md" }) {
  const markSize =
    size === "lg"
      ? "h-12 w-12"
      : size === "sm"
      ? "h-8 w-8"
      : "h-10 w-10";

  const iconSize =
    size === "lg" ? 26 : size === "sm" ? 16 : 20;

  return (
    <div className="flex items-center gap-3">
      <div
        className={`flex ${markSize} shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-500/20`}
      >
        <Compass size={iconSize} strokeWidth={2.25} />
      </div>

      {showText && (
        <div className="leading-tight">
          <p className="font-bold text-foreground">
            StudyPilot{" "}
            <span className="text-indigo-500">AI</span>
          </p>

          <p className="text-xs text-muted-foreground">
            AI-powered study assistant
          </p>
        </div>
      )}
    </div>
  );
}

export default Logo;
