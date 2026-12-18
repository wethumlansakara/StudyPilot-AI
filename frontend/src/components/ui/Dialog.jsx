import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { m, useIsPresent } from "framer-motion";

const FOCUSABLE =
  "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])";

// Tab goes round inside the panel and never out of it
function keepTabInside(event, panel) {
  const items = [...panel.querySelectorAll(FOCUSABLE)].filter((item) => item.checkVisibility());
  const [first, last] = [items[0], items[items.length - 1]];
  const from = document.activeElement;
  const outside = !panel.contains(from) || from === panel;

  if (items.length === 0) {
    event.preventDefault();
    panel.focus();
  } else if (event.shiftKey ? outside || from === first : outside || from === last) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

// Modal dialog, named by the element `labelledBy` or by `label`. The page
// behind is inert and Tab stays inside; Escape or a click outside closes it
// unless it's `busy`. Focus starts on the element marked data-autofocus and
// returns to where it was. `top` hangs it from the top of the screen.
// Render it inside <AnimatePresence>.
function Dialog({ labelledBy, label, onClose, busy = false, top = false, role = "dialog", className = "max-w-lg", children }) {
  const isPresent = useIsPresent();
  const panelRef = useRef(null);
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    if (!isPresent) {
      return undefined;
    }

    const page = document.getElementById("root");
    const panel = panelRef.current;

    page.inert = true;
    (panel.querySelector("[data-autofocus]") || panel).focus({ preventScroll: true });

    return () => {
      page.inert = false;
      opener?.focus?.({ preventScroll: true });
    };
  }, [isPresent, opener]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Tab" && isPresent) {
        keepTabInside(event, panelRef.current);
      } else if (event.key === "Escape" && isPresent) {
        // Only the dialog closes, not a panel behind it
        event.stopImmediatePropagation();

        if (!busy) {
          onClose();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown, true);

    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [busy, isPresent, onClose]);

  return createPortal(
    <m.div
      className={`fixed inset-0 z-60 flex justify-center ${top ? "items-start p-4 pt-[12vh]" : "items-end p-3 sm:items-center sm:p-6"}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
    >
      <div
        aria-hidden="true"
        onClick={busy ? undefined : onClose}
        className="absolute inset-0 bg-[rgb(6_12_32/0.5)] backdrop-blur-sm"
      />

      <m.div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={label}
        tabIndex={-1}
        initial={{ y: 36, scale: 0.97 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 24, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 340, damping: 30 }}
        className={`overlay relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-3xl outline-none ${className}`}
      >
        {children}
      </m.div>
    </m.div>,
    document.body
  );
}

export default Dialog;
