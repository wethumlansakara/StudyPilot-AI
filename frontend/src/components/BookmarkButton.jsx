import { Bookmark, BookmarkCheck } from "lucide-react";

function BookmarkButton({
  saved,
  busy = false,
  onToggle,
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={busy}
      aria-pressed={saved}
      title={
        saved
          ? "Remove from Saved Questions"
          : "Save to Saved Questions"
      }
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition disabled:cursor-wait disabled:opacity-60 ${
        saved
          ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-500 hover:bg-indigo-500/20"
          : "border-border text-muted-foreground hover:bg-hover hover:text-foreground"
      }`}
    >
      {saved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
      {saved ? "Saved" : "Save"}
    </button>
  );
}

export default BookmarkButton;
