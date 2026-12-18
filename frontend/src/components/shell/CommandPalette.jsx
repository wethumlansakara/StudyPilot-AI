import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { m } from "framer-motion";
import { BookOpen, CornerDownLeft, FileText, GraduationCap, Layers, Plus, Search, Target } from "lucide-react";

import { NAV_ITEMS } from "./navItems";

const MAX_PER_GROUP = 5;

function buildItems({ subjects, documents, quizzes, decks }) {
  const subjectName = Object.fromEntries(subjects.map((subject) => [subject.id, subject.name]));

  return [
    ...subjects.map((subject) => ({
      group: "Subjects", icon: BookOpen, label: subject.name, to: `/subjects/${subject.id}`,
    })),
    ...documents.map((doc) => ({
      group: "Ask about a PDF", icon: FileText, label: doc.filename, hint: subjectName[doc.subject_id], to: `/ai-assistant?document=${doc.id}`,
    })),
    ...quizzes.map((quiz) => ({
      group: "Quizzes", icon: quiz.is_exam ? GraduationCap : Target, label: quiz.title, hint: subjectName[quiz.subject_id], to: `/subjects/${quiz.subject_id}/quizzes/${quiz.id}`,
    })),
    ...decks.map((deck) => ({
      group: "Flashcards", icon: Layers, label: deck.title, hint: subjectName[deck.subject_id], to: `/subjects/${deck.subject_id}/flashcards/${deck.id}`,
    })),
    ...NAV_ITEMS.map((item) => ({ group: "Go to", icon: item.icon, label: item.label, to: item.path })),
    { group: "Go to", icon: Plus, label: "New subject", to: "/subjects?new=1" },
  ];
}

function CommandPalette({ study, onClose }) {
  const navigate = useNavigate();
  const listRef = useRef(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);

  const { subjects, documents, quizzes, decks } = study;
  const items = useMemo(
    () => buildItems({ subjects, documents, quizzes, decks }),
    [subjects, documents, quizzes, decks]
  );

  const results = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const perGroup = {};

    return items.filter((item) => {
      const text = `${item.label} ${item.hint || ""}`.toLowerCase();

      // Until something is typed, offer only subjects and pages
      const matches = words.length
        ? words.every((word) => text.includes(word))
        : item.group === "Subjects" || item.group === "Go to";

      if (!matches) return false;

      perGroup[item.group] = (perGroup[item.group] || 0) + 1;

      return item.group === "Go to" || perGroup[item.group] <= MAX_PER_GROUP;
    });
  }, [items, query]);

  useEffect(() => {
    listRef.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  function open(item) {
    onClose();
    navigate(item.to);
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      onClose();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();

      if (results.length) {
        const step = event.key === "ArrowDown" ? 1 : -1;

        setSelected((current) => (current + step + results.length) % results.length);
      }
    } else if (event.key === "Enter" && results[selected]) {
      event.preventDefault();
      open(results[selected]);
    }
  }

  return createPortal(
    <m.div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
    >
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-slate-950/50" />

      <div role="dialog" aria-modal="true" aria-label="Search StudyPilot" className="overlay relative w-full max-w-xl overflow-hidden rounded-2xl">
        <div className="flex items-center gap-3 border-b border-border px-5">
          <Search size={20} className="shrink-0 text-muted-foreground" />
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(0);
            }}
            onKeyDown={handleKeyDown}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            aria-activedescendant={results[selected] ? `palette-${selected}` : undefined}
            aria-label="Search subjects, PDFs, quizzes and pages"
            placeholder="Search subjects, PDFs, quizzes..."
            className="h-15 flex-1 bg-transparent text-lg outline-none! placeholder:text-muted-foreground"
          />
        </div>

        <div ref={listRef} id="palette-results" role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 && (
            <p className="px-3 py-8 text-center text-foreground-soft">Nothing matches "{query.trim()}".</p>
          )}

          {results.map((item, index) => {
            const Icon = item.icon;
            const active = index === selected;

            return (
              <div key={`${item.to}-${item.label}`}>
                {item.group !== results[index - 1]?.group && (
                  <p className="px-3 pb-1 pt-3 text-sm font-semibold text-muted-foreground">{item.group}</p>
                )}
                <div
                  id={`palette-${index}`}
                  role="option"
                  aria-selected={active}
                  onClick={() => open(item)}
                  onPointerMove={() => setSelected(index)}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 ${active ? "bg-primary text-white" : ""}`}
                >
                  <Icon size={18} className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.hint && (
                    <span className={`max-w-40 truncate text-sm ${active ? "text-white/85" : "text-muted-foreground"}`}>{item.hint}</span>
                  )}
                  {active && <CornerDownLeft size={16} className="shrink-0" />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </m.div>,
    document.body
  );
}

export default CommandPalette;
