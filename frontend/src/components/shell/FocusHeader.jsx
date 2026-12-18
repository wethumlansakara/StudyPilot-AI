import { Link } from "react-router-dom";
import { X } from "lucide-react";

import { usePageTitle } from "../../lib/usePageTitle";
import ThemeToggle from "../ThemeToggle";

// Quizzes and flashcards run full screen: no navigation, one way out.
// `tabTitle` null leaves the browser tab's title alone. The title arrives from
// the list it was opened from (SharedTitle), so have one from the first render.
function FocusHeader({ backTo, backLabel, title, tabTitle = title, detail }) {
  usePageTitle(tabTitle);

  return (
    <header className="sticky top-0 z-30 dock border-b">
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-3 sm:px-6">
        <Link
          to={backTo}
          viewTransition
          aria-label={backLabel}
          title={backLabel}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-foreground-soft transition-colors hover:bg-hover hover:text-foreground"
        >
          <X size={24} />
        </Link>

        <div className="min-w-0 flex-1 text-center">
          <h1 className="shared-title mx-auto truncate text-lg font-bold leading-tight">{title}</h1>
          {detail && <p className="truncate text-sm text-foreground-soft">{detail}</p>}
        </div>

        <ThemeToggle />
      </div>
    </header>
  );
}

export default FocusHeader;
