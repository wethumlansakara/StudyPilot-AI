import { m } from "framer-motion";
import { Bookmark } from "lucide-react";

function BookmarkButton({ saved, busy = false, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={busy}
      aria-pressed={saved}
      title={saved ? "Remove from Saved questions" : "Keep in Saved questions"}
      className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 ${
        saved ? "bg-marker text-ink" : "text-foreground-soft hover:bg-foreground/7 hover:text-foreground"
      }`}
    >
      <m.span
        key={String(saved)}
        initial={saved ? { scale: 0.4, rotate: -20 } : false}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 500, damping: 14 }}
      >
        <Bookmark size={15} fill={saved ? "currentColor" : "none"} />
      </m.span>
      {saved ? "Saved" : "Save"}
    </button>
  );
}

export default BookmarkButton;
