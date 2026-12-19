// Opens the list of keyboard shortcuts from anywhere. ShortcutsHost listens.
export const SHORTCUTS_EVENT = "studypilot:shortcuts";

export function openShortcuts() {
  window.dispatchEvent(new Event(SHORTCUTS_EVENT));
}
