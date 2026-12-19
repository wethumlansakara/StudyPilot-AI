import { ConnectionError } from "../lib/network";
import { expireSession } from "../lib/session";

// Set VITE_API_URL to use a backend elsewhere. Without it, the backend
// is port 8000 of whichever machine served this page: localhost:8000 on
// this PC, and still reachable from a phone on the same WiFi.
const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  `${window.location.protocol}//${window.location.hostname}:8000`
).replace(/\/+$/, "");


// ============================================================
// AUTH HEADER
// ============================================================

function getAuthHeaders() {
  const token = localStorage.getItem("access_token");

  return {
    Authorization: `Bearer ${token}`,
    // So "today" on the backend is the student's own day
    "X-Timezone": Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  };
}


// ============================================================
// REQUESTS
// ============================================================

// fetch() that fails with a message for people instead of "Failed to fetch"
async function request(url, options) {
  try {
    return await fetch(url, options);
  } catch (err) {
    throw err.name === "AbortError" ? err : new ConnectionError();
  }
}

// request() for everything that needs an account. A 401 means the session
// is over, so it signs the user out and sends them to the login page.
async function authFetch(url, options) {
  const response = await request(url, options);

  if (response.status === 401) {
    const { detail } = await response.clone().json().catch(() => ({}));

    // Deleting an account answers a wrong password with a 401 too. And a
    // late reply to an old session mustn't end one that has just begun.
    if (
      detail !== "Incorrect password." &&
      options.headers.Authorization === getAuthHeaders().Authorization
    ) {
      expireSession();
    }
  }

  return response;
}


// A JSON request to a protected endpoint: the reply, or an Error with the
// backend's own message
async function sendJson(method, path, body, problem) {
  const response = await authFetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    body: JSON.stringify(body),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(typeof data.detail === "string" ? data.detail : problem);
  }

  return data;
}


// ============================================================
// HEALTH CHECK
// ============================================================

export async function checkBackendHealth() {
  const response = await request(
    `${API_BASE_URL}/health`
  );

  if (!response.ok) {
    throw new Error(
      "Could not connect to StudyPilot backend."
    );
  }

  return response.json();
}


// ============================================================
// REGISTER
// ============================================================

export async function registerUser(
  name,
  email,
  password
) {
  const response = await request(
    `${API_BASE_URL}/auth/register`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      body: JSON.stringify({
        name,
        email,
        password,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail || "Could not create account."
    );
  }

  return data;
}


// ============================================================
// LOGIN
// ============================================================

export async function loginUser(
  email,
  password
) {
  const response = await request(
    `${API_BASE_URL}/auth/login`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      body: JSON.stringify({
        email,
        password,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail || "Could not sign in."
    );
  }

  return data;
}


// ============================================================
// CURRENT USER
// ============================================================

export async function getCurrentUser() {
  const token = localStorage.getItem(
    "access_token"
  );

  if (!token) {
    throw new Error(
      "No authentication token found."
    );
  }

  const response = await authFetch(
    `${API_BASE_URL}/auth/me`,
    {
      method: "GET",

      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load user information."
    );
  }

  return data;
}


// ============================================================
// SUBJECTS
// ============================================================

// Get all subjects
export async function getSubjects() {
  const response = await authFetch(
    `${API_BASE_URL}/subjects`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load subjects."
    );
  }

  return data;
}


// Create subject
export async function createSubject(
  name,
  description = null
) {
  const response = await authFetch(
    `${API_BASE_URL}/subjects`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },

      body: JSON.stringify({
        name,
        description,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not create subject."
    );
  }

  return data;
}


// Rename a subject / change its description
export async function updateSubject(
  subjectId,
  name,
  description = null
) {
  const response = await authFetch(
    `${API_BASE_URL}/subjects/${subjectId}`,
    {
      method: "PATCH",

      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },

      body: JSON.stringify({
        name,
        description,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not update subject."
    );
  }

  return data;
}


// Get one subject
export async function getSubject(
  subjectId
) {
  const response = await authFetch(
    `${API_BASE_URL}/subjects/${subjectId}`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load subject."
    );
  }

  return data;
}


// Delete subject
export async function deleteSubject(
  subjectId
) {
  const response = await authFetch(
    `${API_BASE_URL}/subjects/${subjectId}`,
    {
      method: "DELETE",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not delete subject."
    );
  }

  return data;
}


// ============================================================
// DOCUMENTS
// ============================================================

// Get all documents belonging to logged-in student
export async function getDocuments() {
  const response = await authFetch(
    `${API_BASE_URL}/documents`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load study materials."
    );
  }

  return data;
}


// ============================================================
// UPLOAD PDF
// ============================================================

export async function uploadPdf(
  file,
  subjectId = null
) {
  const formData = new FormData();

  formData.append(
    "file",
    file
  );

  const params = new URLSearchParams();

  if (subjectId !== null && subjectId !== undefined && subjectId !== "") {
    params.set("subject_id", subjectId);
  }

  const query = params.toString();

  const response = await authFetch(
    `${API_BASE_URL}/upload-pdf${query ? `?${query}` : ""}`,
    {
      method: "POST",

      headers: {
        ...getAuthHeaders(),
      },

      body: formData,
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not upload PDF."
    );
  }

  return data;
}


// ============================================================
// DELETE DOCUMENT
// ============================================================

export async function deleteDocument(
  documentId
) {
  const response = await authFetch(
    `${API_BASE_URL}/documents/${documentId}`,
    {
      method: "DELETE",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not delete document."
    );
  }

  return data;
}


// ============================================================
// ASK STUDYPILOT AI
// ============================================================

// `history` is the conversation so far, oldest first, as
// [{ role: "user" | "assistant", content }], for follow-up questions.
function askRequest(
  question,
  { subjectId = null, documentId = null, topK = 3, history = [], signal }
) {
  return {
    method: "POST",
    signal,

    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },

    body: JSON.stringify({
      question,
      subject_id: subjectId !== null ? Number(subjectId) : null,
      document_id: documentId !== null ? Number(documentId) : null,
      top_k: topK,
      history,
    }),
  };
}

// The whole answer in one piece
export async function askStudyPilot(
  question,
  options = {}
) {
  const response = await authFetch(
    `${API_BASE_URL}/ask`,
    askRequest(question, options)
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not get an AI answer."
    );
  }

  return data;
}

// Yields { event, data } for each server-sent event in a response
async function* readEvents(response) {
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";

  for (;;) {
    const { value, done } = await reader.read();

    if (done) {
      return;
    }

    const blocks = (buffer + value).split("\n\n");

    buffer = blocks.pop();

    for (const block of blocks) {
      yield {
        event: block.match(/^event: (.*)$/m)?.[1],
        data: JSON.parse(block.match(/^data: (.*)$/m)[1]),
      };
    }
  }
}

// The answer as it is written. Calls onSources(sources) once, then
// onToken(text) for every new piece, and resolves to { answer, sources }.
// If the stream breaks before any text, it asks again without streaming.
export async function streamStudyPilot(
  question,
  { onSources, onToken, ...options } = {}
) {
  const response = await authFetch(
    `${API_BASE_URL}/ask/stream`,
    askRequest(question, options)
  );

  if (!response.ok) {
    const { detail } = await response.json().catch(() => ({}));

    throw new Error(detail || "Could not get an AI answer.");
  }

  let answer = "";
  let sources = [];
  let failure = null;

  try {
    for await (const { event, data } of readEvents(response)) {
      if (event === "sources") {
        sources = data.sources;
        onSources?.(sources);
      } else if (event === "token") {
        answer += data.text;
        onToken?.(data.text);
      } else if (event === "done") {
        return { answer, sources };
      } else if (event === "error") {
        failure = new Error(data.detail);
        break;
      }
    }
  } catch (err) {
    // They pressed Stop. Anything else is a broken connection.
    if (err.name === "AbortError") {
      throw err;
    }
  }

  if (failure) {
    throw failure;
  }

  if (answer) {
    throw new Error("The answer was cut off. Please ask again.");
  }

  const result = await askStudyPilot(question, options);

  onSources?.(result.sources);

  return result;
}


// ============================================================
// CITATION PREVIEWS
// ============================================================

// Fetch a document's original PDF with the user's token and return
// a blob: URL an <iframe> can show. The caller must revoke it with
// URL.revokeObjectURL when done. Throws with err.status === 404 when
// the PDF isn't stored (older uploads) - fall back to page text.
export async function getDocumentFileUrl(
  documentId
) {
  const response = await authFetch(
    `${API_BASE_URL}/documents/${documentId}/file`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  if (!response.ok) {
    let detail = "";

    try {
      detail = (await response.json()).detail;
    } catch {
      // Non-JSON error body - use the generic message
    }

    const error = new Error(
      detail || "Could not load the PDF."
    );

    error.status = response.status;

    throw error;
  }

  const blob = await response.blob();

  return URL.createObjectURL(blob);
}


// A picture of one page, as a blob. Only for PDFs with a stored file.
export async function getPageImage(documentId, pageNumber, width) {
  const response = await authFetch(
    `${API_BASE_URL}/documents/${documentId}/pages/${pageNumber}/image?width=${width}`,
    { headers: getAuthHeaders() }
  );

  if (!response.ok) {
    throw new Error("Could not load this page.");
  }

  return response.blob();
}


// Where a passage is on that picture: boxes of { x, y, width, height } as
// fractions of it. Empty if it can't be found.
export async function locatePassage(documentId, pageNumber, text) {
  const { boxes } = await sendJson(
    "POST",
    `/documents/${documentId}/pages/${pageNumber}/highlight`,
    { text },
    "Could not find the passage."
  );

  return boxes;
}


// Put a PDF in another subject, or in none with null
export function moveDocument(documentId, subjectId) {
  return sendJson("PATCH", `/documents/${documentId}`, { subject_id: subjectId }, "Could not move this PDF.");
}


// Extracted text of one document page (works for every upload)
export async function getDocumentPage(
  documentId,
  pageNumber
) {
  const response = await authFetch(
    `${API_BASE_URL}/documents/${documentId}/pages/${pageNumber}`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load this page."
    );
  }

  return data;
}


// ============================================================
// AI SUMMARIES
// ============================================================

// Generate a new summary (per document, or subject-wide if documentId is null)
export async function generateSummary(
  subjectId,
  documentId,
  summaryType = "short"
) {
  const response = await authFetch(
    `${API_BASE_URL}/summarize`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },

      body: JSON.stringify({
        subject_id: Number(subjectId),
        document_id:
          documentId === null || documentId === ""
            ? null
            : Number(documentId),
        summary_type: summaryType,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not generate summary."
    );
  }

  return data;
}


// List saved summaries, optionally filtered by subject/document
export async function getSummaries(
  subjectId,
  documentId
) {
  const params = new URLSearchParams();

  if (subjectId !== undefined && subjectId !== null) {
    params.set("subject_id", subjectId);
  }

  if (documentId !== undefined && documentId !== null) {
    params.set("document_id", documentId);
  }

  const query = params.toString();

  const response = await authFetch(
    `${API_BASE_URL}/summaries${query ? `?${query}` : ""}`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load summaries."
    );
  }

  return data;
}


// Delete a saved summary
export async function deleteSummary(
  summaryId
) {
  const response = await authFetch(
    `${API_BASE_URL}/summaries/${summaryId}`,
    {
      method: "DELETE",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not delete summary."
    );
  }

  return data;
}


// ============================================================
// QUIZZES
// ============================================================

// Generate a new quiz (per document, or subject-wide if documentId is null).
// focusTopic turns it into a targeted drill of one weak topic.
export async function generateQuiz(
  subjectId,
  documentId,
  numMcq = 5,
  numWritten = 2,
  title = null,
  focusTopic = null
) {
  const response = await authFetch(
    `${API_BASE_URL}/quizzes`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },

      body: JSON.stringify({
        subject_id: Number(subjectId),
        document_id:
          documentId === null || documentId === ""
            ? null
            : Number(documentId),
        num_mcq: Number(numMcq),
        num_written: Number(numWritten),
        title,
        focus_topic: focusTopic,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not generate quiz."
    );
  }

  return data;
}


// List quizzes, optionally filtered by subject/document
export async function getQuizzes(
  subjectId,
  documentId
) {
  const params = new URLSearchParams();

  if (subjectId !== undefined && subjectId !== null) {
    params.set("subject_id", subjectId);
  }

  if (documentId !== undefined && documentId !== null) {
    params.set("document_id", documentId);
  }

  const query = params.toString();

  const response = await authFetch(
    `${API_BASE_URL}/quizzes${query ? `?${query}` : ""}`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load quizzes."
    );
  }

  return data;
}


// Get one quiz for taking (answers are not included)
export async function getQuiz(
  quizId
) {
  const response = await authFetch(
    `${API_BASE_URL}/quizzes/${quizId}`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load quiz."
    );
  }

  return data;
}


// Delete a quiz
export async function deleteQuiz(
  quizId
) {
  const response = await authFetch(
    `${API_BASE_URL}/quizzes/${quizId}`,
    {
      method: "DELETE",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not delete quiz."
    );
  }

  return data;
}


// Start the clock on a timed exam, or get the one already running
export async function startTimedExam(
  quizId
) {
  const response = await authFetch(
    `${API_BASE_URL}/quizzes/${quizId}/start`,
    {
      method: "POST",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not start the exam."
    );
  }

  // This session lasts longer than the exam does
  localStorage.setItem("access_token", data.access_token);

  return data;
}


// Submit answers and get the quiz graded
export async function submitQuizAttempt(
  quizId,
  answers
) {
  const response = await authFetch(
    `${API_BASE_URL}/quizzes/${quizId}/attempts`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },

      body: JSON.stringify({ answers }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not submit quiz attempt."
    );
  }

  return data;
}


// Say whether a written answer was right. The reply has the new score.
export function markWrittenAnswer(quizId, attemptId, questionId, isCorrect) {
  return sendJson(
    "PATCH",
    `/quizzes/${quizId}/attempts/${attemptId}/answers/${questionId}`,
    { is_correct: isCorrect },
    "Could not save your mark."
  );
}


// List past attempts for one quiz
export async function getQuizAttempts(
  quizId
) {
  const response = await authFetch(
    `${API_BASE_URL}/quizzes/${quizId}/attempts`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load quiz attempts."
    );
  }

  return data;
}


// ============================================================
// FLASHCARDS
// ============================================================

// Generate a new flashcard deck (per document, or subject-wide if documentId is null)
export async function generateFlashcards(
  subjectId,
  documentId,
  numCards = 10
) {
  const response = await authFetch(
    `${API_BASE_URL}/flashcards`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },

      body: JSON.stringify({
        subject_id: Number(subjectId),
        document_id:
          documentId === null || documentId === ""
            ? null
            : Number(documentId),
        num_cards: Number(numCards),
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not generate flashcards."
    );
  }

  return data;
}


// List flashcard decks, optionally filtered by subject/document
export async function getFlashcardDecks(
  subjectId,
  documentId
) {
  const params = new URLSearchParams();

  if (subjectId !== undefined && subjectId !== null) {
    params.set("subject_id", subjectId);
  }

  if (documentId !== undefined && documentId !== null) {
    params.set("document_id", documentId);
  }

  const query = params.toString();

  const response = await authFetch(
    `${API_BASE_URL}/flashcards${query ? `?${query}` : ""}`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load flashcard decks."
    );
  }

  return data;
}


// Get one deck with all of its cards
export async function getFlashcardDeck(
  deckId
) {
  const response = await authFetch(
    `${API_BASE_URL}/flashcards/${deckId}`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load flashcard deck."
    );
  }

  return data;
}


// Delete a flashcard deck
export async function deleteFlashcardDeck(
  deckId
) {
  const response = await authFetch(
    `${API_BASE_URL}/flashcards/${deckId}`,
    {
      method: "DELETE",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not delete flashcard deck."
    );
  }

  return data;
}


// Mark one card as known/unknown
export async function updateFlashcardStatus(
  deckId,
  cardId,
  isKnown
) {
  const response = await authFetch(
    `${API_BASE_URL}/flashcards/${deckId}/cards/${cardId}`,
    {
      method: "PATCH",

      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },

      body: JSON.stringify({ is_known: isKnown }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not update flashcard."
    );
  }

  return data;
}


// ============================================================
// ADMIN
// ============================================================

// Platform-wide stats (admin only)
export async function getAdminStats() {
  const response = await authFetch(
    `${API_BASE_URL}/admin/stats`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load platform stats."
    );
  }

  return data;
}


// List of all registered users (admin only)
export async function getAdminUsers() {
  const response = await authFetch(
    `${API_BASE_URL}/admin/users`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load users."
    );
  }

  return data;
}


// ============================================================
// EXAM MODE
// ============================================================

// Generate a comprehensive, subject-wide practice exam
export async function startExam(
  subjectId,
  numQuestions = 15,
  timeLimitMinutes = null
) {
  const response = await authFetch(
    `${API_BASE_URL}/exam`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },

      body: JSON.stringify({
        subject_id: Number(subjectId),
        num_questions: Number(numQuestions),
        time_limit_minutes: timeLimitMinutes,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not generate exam."
    );
  }

  return data;
}


// ============================================================
// PROGRESS DASHBOARD
// ============================================================

export async function getProgress() {
  const response = await authFetch(
    `${API_BASE_URL}/progress`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load progress."
    );
  }

  return data;
}


// ============================================================
// DELETE MY ACCOUNT
// ============================================================

export function updateMyName(name) {
  return sendJson("PATCH", "/auth/me", { name }, "Could not change your name.");
}


export function changeMyPassword(currentPassword, newPassword) {
  return sendJson(
    "POST",
    "/auth/password",
    { current_password: currentPassword, new_password: newPassword },
    "Could not change your password."
  );
}


export async function deleteMyAccount(
  password
) {
  const response = await authFetch(
    `${API_BASE_URL}/auth/me`,
    {
      method: "DELETE",

      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },

      body: JSON.stringify({ password }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not delete your account."
    );
  }

  return data;
}


// ============================================================
// ADMIN: DELETE A USER
// ============================================================

export async function deleteUserAsAdmin(
  userId
) {
  const response = await authFetch(
    `${API_BASE_URL}/admin/users/${userId}`,
    {
      method: "DELETE",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not delete this user."
    );
  }

  return data;
}


// ============================================================
// SAVED QUESTIONS (BOOKMARKS)
// ============================================================

// Bookmark a question/answer. Saving the same question again
// refreshes the existing bookmark instead of duplicating it.
export async function saveQuestion({
  question,
  answer,
  sourceType = "ai_chat",
  subjectId = null,
  citations = null,
}) {
  const response = await authFetch(
    `${API_BASE_URL}/saved-questions`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },

      body: JSON.stringify({
        question,
        answer,
        source_type: sourceType,
        subject_id:
          subjectId === null || subjectId === undefined || subjectId === ""
            ? null
            : Number(subjectId),
        citations: citations?.length ? citations : null,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not save this question."
    );
  }

  return data;
}


// List saved questions (optionally only one subject's)
export async function getSavedQuestions(
  subjectId = null
) {
  const params = new URLSearchParams();

  if (subjectId !== undefined && subjectId !== null) {
    params.set("subject_id", subjectId);
  }

  const query = params.toString();

  const response = await authFetch(
    `${API_BASE_URL}/saved-questions${query ? `?${query}` : ""}`,
    {
      method: "GET",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not load saved questions."
    );
  }

  return data;
}


// Remove a bookmark
export async function deleteSavedQuestion(
  itemId
) {
  const response = await authFetch(
    `${API_BASE_URL}/saved-questions/${itemId}`,
    {
      method: "DELETE",

      headers: {
        ...getAuthHeaders(),
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.detail ||
        "Could not remove saved question."
    );
  }

  return data;
}


export default API_BASE_URL;