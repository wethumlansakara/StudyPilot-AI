const NOTICE_KEY = "session_notice";

export const SESSION_EXPIRED_EVENT = "studypilot:session-expired";

// Sign out after the backend rejects the token. App.jsx hears the event
// and opens the login page, which shows the notice left here.
export function expireSession() {
  localStorage.removeItem("access_token");

  try {
    sessionStorage.setItem(NOTICE_KEY, "Session expired. Please sign in again.");
  } catch {
    // Storage is full or blocked: they just don't see why
  }

  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

// The page someone was sent to the login page from, or Home
export function returnPath(location) {
  return location.state?.from || "/dashboard";
}

export function readSessionNotice() {
  return sessionStorage.getItem(NOTICE_KEY) || "";
}

export function clearSessionNotice() {
  sessionStorage.removeItem(NOTICE_KEY);
}
