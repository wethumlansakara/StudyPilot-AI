import { useSyncExternalStore } from "react";

// Whether the cinematic intro is on screen. It opens by itself once per
// browser session, and again whenever something calls playIntro().

const SEEN_KEY = "studypilot_intro_seen";
const listeners = new Set();

let returnFocusTo = null;

export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function alreadySeen() {
  try {
    return Boolean(sessionStorage.getItem(SEEN_KEY));
  } catch {
    return true;
  }
}

let open = !alreadySeen() && !prefersReducedMotion();

// While this is set, entrance animations in the page wait for the intro.
// index.html sets it too, so the very first paint is already dark.
function holdPage(hold) {
  document.documentElement.toggleAttribute("data-intro", hold);
}

holdPage(open);

function setOpen(next) {
  open = next;
  listeners.forEach((listener) => listener());
}

export function markIntroSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, "true");
  } catch {
    // Storage is blocked, so there is nothing to remember it with
  }
}

export function playIntro() {
  returnFocusTo = document.activeElement;
  holdPage(true);
  setOpen(true);
}

// The intro has started to dissolve, so the page may start moving
export function revealPage() {
  holdPage(false);
}

export function closeIntro() {
  holdPage(false);
  setOpen(false);
}

// Call once the page can take focus again
export function restoreFocus() {
  returnFocusTo?.focus({ preventScroll: true });
  returnFocusTo = null;
}

function subscribe(listener) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

export function useIntroOpen() {
  return useSyncExternalStore(subscribe, () => open);
}
