// The request never got an answer: no connection, or the backend is down.
// `lead` is the first half of the message, for a page that can say more.
export class ConnectionError extends Error {
  constructor() {
    const lead = navigator.onLine ? "Can't reach StudyPilot right now." : "You're offline.";

    super(`${lead} Check your connection and try again.`);
    this.name = "ConnectionError";
    this.lead = lead;
  }
}

// For failures while the student's answers are kept on this device
export function answersSafeMessage(err, fallback) {
  return err instanceof ConnectionError ? `${err.lead} Your answers are safe.` : err.message || fallback;
}
