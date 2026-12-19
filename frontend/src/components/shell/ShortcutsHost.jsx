import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { X } from "lucide-react";

import { SHORTCUTS_EVENT } from "../../lib/shortcuts";
import Dialog from "../ui/Dialog";
import IconButton from "../ui/IconButton";
import Kbd from "../ui/Kbd";
import { isTypingTarget } from "../ui/helpers";

const MOD_KEY = /mac/i.test(navigator.userAgent) ? "⌘" : "Ctrl";

const GROUPS = [
  {
    title: "Anywhere",
    items: [
      { keys: [MOD_KEY, "K"], text: "Search everything" },
      { keys: ["/"], text: "Jump to the search or question box" },
      { keys: ["N"], text: "New subject, on the Subjects page" },
      { keys: ["Esc"], text: "Close what's open" },
      { keys: ["?"], text: "Show this list" },
    ],
  },
  {
    title: "Flashcards",
    items: [
      { keys: ["Space"], text: "Flip the card" },
      { keys: ["2", "→"], text: "Got it" },
      { keys: ["1", "←"], text: "Still learning" },
    ],
  },
  {
    title: "Quizzes and exams",
    items: [
      { keys: ["A", "B", "C", "D"], text: "Choose an answer" },
      { keys: ["F"], text: "Flag for review" },
      { keys: ["Enter"], text: "Next question" },
      { keys: ["←", "→"], text: "Move between questions" },
    ],
  },
  {
    title: "PDFs and summaries",
    items: [{ keys: ["←", "→"], text: "Previous or next page" }],
  },
];

// The list of keyboard shortcuts. Press ? on any signed-in page.
function ShortcutsHost() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = () => setOpen(true);

    function handleKeyDown(event) {
      if (event.key === "?" && !isTypingTarget(event.target) && !document.querySelector('[aria-modal="true"]')) {
        event.preventDefault();
        show();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener(SHORTCUTS_EVENT, show);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener(SHORTCUTS_EVENT, show);
    };
  }, []);

  return (
    <AnimatePresence>
      {open && (
        <Dialog labelledBy="shortcuts-title" onClose={() => setOpen(false)} className="max-w-3xl">
          <div className="overflow-y-auto p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <h2 id="shortcuts-title" className="text-2xl font-bold">Keyboard shortcuts</h2>
              <IconButton icon={X} size={20} label="Close" onClick={() => setOpen(false)} />
            </div>

            <div className="mt-5 grid grid-cols-1 gap-x-12 gap-y-7 sm:grid-cols-2">
              {GROUPS.map((group) => (
                <section key={group.title}>
                  <h3 className="font-bold">{group.title}</h3>
                  <dl className="mt-2">
                    {group.items.map((item) => (
                      <div key={item.text} className="flex min-h-10 items-center justify-between gap-4">
                        <dt className="text-[15px] text-foreground-soft">{item.text}</dt>
                        <dd className="flex shrink-0 gap-1">
                          {item.keys.map((key) => <Kbd key={key}>{key}</Kbd>)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          </div>
        </Dialog>
      )}
    </AnimatePresence>
  );
}

export default ShortcutsHost;
