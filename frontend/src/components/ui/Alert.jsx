import { AlertCircle, CheckCircle2, RotateCcw, X } from "lucide-react";

const TONES = {
  error: { icon: AlertCircle, className: "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300" },
  success: { icon: CheckCircle2, className: "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300" },
};

// A message about something that just failed or worked. `onRetry` adds a
// button to try it again.
function Alert({ tone = "error", onRetry, onDismiss, className = "", children }) {
  const { icon: Icon, className: toneClass } = TONES[tone];

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-[15px] font-medium ${toneClass} ${className}`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" />
      <span className="min-w-0 flex-1 break-words">{children}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="-my-2.5 flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 font-bold underline-offset-4 hover:underline"
        >
          <RotateCcw size={15} />
          Retry
        </button>
      )}
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="-my-2.5 -mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-current/10">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

export default Alert;
