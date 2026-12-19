import { useSyncExternalStore } from "react";

// `if (await confirmAction({ title, text, action }))` in place of
// window.confirm. <ConfirmHost>, on every signed-in page, shows the dialog.

const listeners = new Set();

let request = null;

function setRequest(next) {
  request = next;
  listeners.forEach((listener) => listener());
}

export function confirmAction(options) {
  request?.resolve(false);

  return new Promise((resolve) => setRequest({ ...options, resolve }));
}

export function answerConfirm(answer) {
  request?.resolve(answer);
  setRequest(null);
}

function subscribe(listener) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

export function useConfirmRequest() {
  return useSyncExternalStore(subscribe, () => request);
}
