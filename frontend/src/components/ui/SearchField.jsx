import { useEffect, useRef } from "react";
import { Search } from "lucide-react";

import Kbd from "./Kbd";
import { isTypingTarget } from "./helpers";

// Search box for the page. Press / to jump to it.
function SearchField({ value, onChange, label, className = "" }) {
  const inputRef = useRef(null);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "/" && !isTypingTarget(event.target) && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <div className={`group relative w-full ${className}`}>
      <Search
        size={18}
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-brand-500"
      />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        aria-label={label}
        aria-keyshortcuts="/"
        className="h-12 w-full rounded-xl border border-border bg-surface pl-11 pr-4 text-foreground outline-none transition placeholder:text-muted-foreground hover:border-brand-400 focus:border-brand-400 focus:ring-4 focus:ring-brand-400/25"
      />
      {!value && (
        <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 group-focus-within:hidden lg:block">
          <Kbd>/</Kbd>
        </span>
      )}
    </div>
  );
}

export default SearchField;
