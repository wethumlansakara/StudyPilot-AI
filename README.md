# StudyPilot AI

**A full-stack, RAG-powered study and exam-preparation platform.** Upload your lecture PDFs and StudyPilot turns them into a private study workspace: chat with your notes and see cited sources side by side, then generate summaries, quizzes, exams and flashcards. It also tracks your weak topics and turns each one into a targeted practice quiz.

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL + pgvector](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)
![OpenRouter](https://img.shields.io/badge/LLM-OpenRouter-6566F1)
[![CI](https://github.com/wethumlansakara/StudyPilot-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/wethumlansakara/StudyPilot-AI/actions/workflows/ci.yml)
![Tests](https://img.shields.io/badge/tests-79_passing-brightgreen?logo=pytest&logoColor=white)

---

## Contents

- [Features](#features)
- [How It Works](#how-it-works)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [API Overview](#api-overview)
- [Getting Started](#getting-started)
- [Running Tests](#running-tests)
- [Screenshots](#screenshots)

---

## Features

**PDF upload and processing**
- Upload multiple lecture PDFs, optionally grouped into subjects.
- Text is extracted page by page with PyMuPDF, then split into overlapping chunks and embedded locally.
- The original PDF is kept on disk under a path built from IDs, never from the uploaded filename. It is deleted along with its document, subject or account.

**RAG Q&A chat with citations**
- Answers stream in word by word, with the citations shown first. Follow-ups such as "explain that more simply" use the last few messages.
- Ask questions about one document, one subject, or everything you've uploaded.
- Answers come only from the retrieved passages of your own material.
- Each answer shows clickable source badges (`Lecture_02.pdf · p. 8`). A badge opens a **side-by-side PDF viewer** at the cited page, with the cited passage shown alongside.
- Documents uploaded before PDFs were kept on disk fall back to the extracted page text, with the passage highlighted.

**AI summaries**
- Short or detailed summaries of one document or a whole subject.
- Long material is condensed in stages so it stays within the model's context limit.
- Summaries are saved, so re-reading one doesn't need another AI call.

**Quizzes and exam mode**
- Quizzes mix multiple-choice and written questions, each tagged with a topic.
- Multiple-choice answers are graded automatically. Written answers are shown next to a model answer and explanation.
- **Exam mode** builds a 5–25 question exam across a whole subject, about 80% multiple choice. It adaptively includes more questions on topics where your accuracy is below 70%.

**Timed exams**
- Exams can have a time limit, kept by the server, so reloading or leaving the page doesn't stop the clock.
- Questions can be flagged and revisited. At zero, the answers are handed in automatically.

**Flashcards**
- Spaced repetition (SM-2) schedules every card, and a "due today" queue shows what to review.
- AI-generated question/answer decks with flip-to-reveal cards.
- Mark cards *Got it* / *Still learning*; known-card progress is saved per deck.

**Saved questions (bookmarks)**
- Bookmark any AI answer or reviewed quiz question with one click.
- Saving the same question again updates the existing bookmark instead of creating a duplicate.
- A dedicated page lets you search, filter by subject, expand answers with citations, and remove bookmarks.

**Subjects, progress and the "Practice Topic" loop**
- A subject library organises documents and everything generated from them.
- A daily activity log keeps the study streak, even after older PDFs or quizzes are deleted.
- The progress dashboard shows average score, attempt history, a per-subject breakdown and flashcard mastery.
- **Weak areas** lists the topics with the lowest accuracy, each with its subject. **Practice Topic** creates a 5-question drill on that topic and opens it straight away, and the result feeds back into the same stats.

**Admin dashboard and security**
- A role-based admin panel shows platform-wide statistics (users, documents, chunks, quizzes, attempts, flashcards) and the user list, and lets admins delete accounts.
- Admins need two things: an entry in the `ADMIN_EMAILS` allowlist, and rights granted on the server with `python grant_admin.py <email>`. Signing up with a listed email never makes anyone an admin. Removing an email from the list takes effect at that person's next login.
- JWT authentication (PyJWT, HS256) and Argon2 password hashing (`pwdlib`).
- Every query is limited to the signed-in user's data.

**Interface**
- Dark and light themes, saved across sessions.
- Responsive layouts for phone, tablet and desktop.
- The dev server is reachable from other devices on the same Wi-Fi network.

---

## How It Works

```
Upload ─► PyMuPDF text extraction (per page)
       ─► clean + split into 1,000-char chunks (200-char overlap)
       ─► embed with all-MiniLM-L6-v2 (384-dim, local ONNX via fastembed)
       ─► store chunks + vectors in PostgreSQL (pgvector), original PDF on disk

Ask ───► embed the question
       ─► cosine-similarity search over only the user's chunks
            (scoped to a document, a subject, or all material)
       ─► send the top passages + question to the LLM via OpenRouter
       ─► return the answer with deduplicated page citations + cited snippets
```

Summaries, quizzes, exams and flashcards use the same chunk store. Small material is sent to the LLM in full. Larger material is first condensed in stages (map-reduce) to fit the model's context window. Quiz output must follow a strict JSON format and is validated before it is saved.

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend — React 19 + Vite"]
        UI["Pages & components<br/>(Tailwind CSS v4)"]
        API["api.js<br/>fetch + Bearer JWT"]
        Viewer["Citation viewer<br/>(blob URL → iframe #page=N)"]
        UI --> API
        UI --> Viewer
    end

    subgraph Server["Backend — FastAPI"]
        Auth["auth.py<br/>JWT · Argon2"]
        Routes["main.py<br/>REST endpoints"]
        RAG["RAG pipeline<br/>chunking · retrieval · prompts"]
        Embed["fastembed (ONNX)<br/>all-MiniLM-L6-v2"]
        Store["storage.py<br/>PDF files on disk"]
        Routes --> Auth
        Routes --> RAG
        RAG --> Embed
        Routes --> Store
    end

    DB[("PostgreSQL + pgvector<br/>users · subjects · documents<br/>chunks (vector 384) · summaries<br/>quizzes · attempts · flashcards<br/>saved_questions · activity_log")]
    LLM["OpenRouter<br/>chat completions"]

    API -- "HTTPS / JSON" --> Routes
    Viewer -- "GET /documents/{id}/file" --> Routes
    Routes -- "psycopg 3" --> DB
    RAG -- "vector search" --> DB
    RAG -- "httpx" --> LLM
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite, React Router 7, Tailwind CSS v4 (semantic theme tokens via `@theme inline`), react-markdown + remark-gfm, lucide-react, oxlint |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic v2, httpx (async LLM calls), PyMuPDF (PDF extraction) |
| **AI / RAG** | `all-MiniLM-L6-v2` via fastembed (ONNX Runtime, no PyTorch; local 384-dim embeddings), free OpenRouter models with automatic fallback on rate limits / outages |
| **Database** | PostgreSQL with `pgvector` (cosine distance `<=>`), psycopg 3; tables, indexes and the extension are created automatically at startup |
| **Security** | JWT bearer auth (PyJWT), Argon2 password hashing (pwdlib), per-user ownership checks on every resource, admin allowlist re-checked at login, secrets in an untracked `.env` |
| **Testing** | pytest + FastAPI `TestClient` (79 tests) |

---

## Project Structure

```
StudyPilot-AI/
├── backend/
│   ├── main.py              # FastAPI app: routes, RAG pipeline, LLM prompts
│   ├── database.py          # Schema setup + all SQL / pgvector queries
│   ├── study.py             # SM-2 scheduling and streak rules
│   ├── auth.py              # JWT creation/verification, Argon2 hashing
│   ├── storage.py           # On-disk PDF storage (uploads/<user>/<doc>.pdf)
│   ├── requirements.txt
│   ├── pytest.ini
│   ├── .env.example         # Template for backend/.env
│   └── tests/
│       ├── conftest.py      # Fixtures: throwaway users, isolated upload dir
│       ├── test_api.py      # Accounts, subjects, PDFs, limits, AI pipeline
│       └── test_study.py    # Flashcards, streak, streaming, timed exams
├── frontend/
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   └── src/
│       ├── App.jsx          # Routes + auth guards
│       ├── main.jsx
│       ├── index.css        # Theme tokens (light/dark)
│       ├── api/api.js       # All backend calls
│       ├── config/profile.js
│       ├── theme/           # ThemeContext.jsx, themeStore.js, useTheme.js
│       ├── components/      # AiChatPanel, CitationViewer, BookmarkButton,
│       │                    # MarkdownContent, Navbar, Footer, EmptyState, ...
│       └── pages/           # Dashboard, Subjects, SubjectWorkspace, Materials,
│                            # AiAssistant, QuizAttempt, FlashcardStudy, Progress,
│                            # SavedQuestions, Admin, Profile, Login, Register, ...
├── docker-compose.yml       # Database + backend + frontend
├── .github/workflows/ci.yml # Tests, lint and build on every push and PR
├── start.bat                # Start backend + frontend in two windows (Windows)
├── start-background.bat     # Start both hidden, logging to logs/
└── stop.bat                 # Stop both servers
```

---

## API Overview

All endpoints except `/`, `/health`, `/auth/register` and `/auth/login` need an `Authorization: Bearer <token>` header. Interactive docs are at `http://127.0.0.1:8000/docs`.

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register` · `POST /auth/login` · `GET /auth/me` · `DELETE /auth/me` |
| Subjects | `POST /subjects` · `GET /subjects` · `GET /subjects/{id}` · `DELETE /subjects/{id}` |
| Documents | `POST /upload-pdf` · `GET /documents` · `DELETE /documents/{id}` · `DELETE /documents` |
| Citation preview | `GET /documents/{id}/file` · `GET /documents/{id}/pages/{n}` |
| RAG | `POST /ask` · `POST /ask/stream` (server-sent events) · `POST /search` |
| Summaries | `POST /summarize` · `GET /summaries` · `GET /summaries/{id}` · `DELETE /summaries/{id}` |
| Quizzes & exams | `POST /quizzes` · `GET /quizzes` · `GET /quizzes/{id}` · `DELETE /quizzes/{id}` · `POST /quizzes/{id}/start` (timed exams) · `POST /quizzes/{id}/attempts` · `GET /quizzes/{id}/attempts` · `POST /exam` |
| Flashcards | `POST /flashcards` · `GET /flashcards` · `GET /flashcards/{id}` · `DELETE /flashcards/{id}` · `PATCH /flashcards/{id}/cards/{card_id}` |
| Saved questions | `POST /saved-questions` · `GET /saved-questions` · `DELETE /saved-questions/{id}` |
| Progress | `GET /progress` |
| Admin | `GET /admin/stats` · `GET /admin/users` · `DELETE /admin/users/{id}` |

---

## Getting Started

### With Docker

You only need [Docker](https://docs.docker.com/get-docker/) with Compose 2.24 or newer:

```bash
docker compose up --build
```

Open `http://localhost:8080`. The first start takes a few minutes: it builds the images and downloads the embedding model (about 90 MB, once).

- **AI features** need a key. Run `cp backend/.env.example backend/.env` and fill in `OPENROUTER_API_KEY` before starting. The `DB_*` values in that file are ignored, and an empty `JWT_SECRET_KEY` is replaced by a random one.
- **Another port:** set `WEB_PORT`, for example `WEB_PORT=3000`.
- **Admin rights:** `docker compose run --rm backend python grant_admin.py <email>`
- **Stop:** `docker compose down` keeps your data. Adding `-v` deletes it.

To run everything without Docker, follow the steps below.

### Prerequisites

- **Python 3.12+**
- **Node.js 20.19+ or 22.12+** (required by Vite 8)
- **PostgreSQL** with the [`pgvector`](https://github.com/pgvector/pgvector) extension installed (StudyPilot runs `CREATE EXTENSION IF NOT EXISTS vector` itself)
- An **[OpenRouter](https://openrouter.ai/) API key**

### 1. Backend

```bash
cd backend
python -m venv venv

# Windows
venv\Scripts\activate
# macOS / Linux
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env        # then fill in the values below
uvicorn main:app --reload
```

The API runs at `http://127.0.0.1:8000`. On first start it creates all tables and indexes, and downloads the embedding model (about 90 MB, once).

**`backend/.env`**

| Variable | Description |
|---|---|
| `OPENROUTER_API_KEY` | Powers all AI features (chat, summaries, quizzes, exams, flashcards) |
| `OPENROUTER_MODEL` | Optional. Primary free model, default `google/gemma-4-26b-a4b-it:free` |
| `OPENROUTER_FALLBACK_MODEL` | Optional. Used once if the primary is rate-limited or unavailable, default `openrouter/free` |
| `OPENROUTER_TIMEOUT_SECONDS` | Optional. Per-request timeout, default `60` |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | PostgreSQL connection |
| `JWT_SECRET_KEY` | Long random string used to sign tokens (required) |
| `JWT_ALGORITHM` | Defaults to `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Session length, default `60` |
| `ADMIN_EMAILS` | Comma-separated emails allowed to be admins. After registering the account, run `python grant_admin.py <email>` |
| `ALLOWED_ORIGINS` | Optional. Comma-separated website origins allowed to call the API. Empty means the local Vite server, including from your Wi-Fi |
| `MAX_UPLOAD_MB`, `MAX_PDF_PAGES`, `MAX_QUESTION_LENGTH` | Optional. Upload and question limits, defaults `20`, `200` and `2000` characters |
| `DB_POOL_MIN_SIZE`, `DB_POOL_MAX_SIZE`, `DB_POOL_TIMEOUT_SECONDS` | Optional. Database connection pool, defaults `1`, `10` and `30` |

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. By default the frontend calls the backend on port 8000 of the same host that served the page (`http://localhost:8000` on your PC), so it also works from a phone on your Wi-Fi at `http://<your-PC-IP>:5173`. For that, start the backend with `--host 0.0.0.0`.

To use a backend somewhere else, copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_URL`. If you change `MAX_UPLOAD_MB` on the backend, set `VITE_MAX_UPLOAD_MB` to match. Both are read when Vite starts or builds.

**Windows shortcut:** from the repo root, `start.bat` launches both servers (or `start-background.bat` to run them hidden), and `stop.bat` stops them.

---

## Running Tests

```bash
cd backend
pytest
```

The **79 tests** cover:

- **Auth:** register, login, JWT contents, and rejection of invalid, expired and forged tokens.
- **Subjects:** create, list, view, delete, and privacy between users.
- **Saved questions:** create, duplicate update, subject filter, and delete ownership.
- **Admin:** authorization (`403` for non-admins, `200` for admins), no admin rights from signing up with a listed email, `grant_admin.py`, and rights being removed at login.
- **Limits and reliability:** upload and text limits, hidden internal errors, slow work staying off the event loop, and the connection pool.
- **Weak topics:** the weak-topic → Practice Topic loop.
- **Timed exams:** the server's clock, one hand-in per start, late answers, and hidden questions before the start.
- **Study features:** SM-2 scheduling, due cards, the activity log and streak, answer streaming with its fallbacks, and conversation history.
- **PDF citations:** file serving and ownership, page-text rebuilding, the fallback for older uploads, and file cleanup when a document, subject or account is deleted.
- **AI pipeline:** fallback to the backup model on `404`/`429`/`502`/`503` and timeouts, no fallback on other errors, tolerant quiz-JSON parsing, and the shape and normalisation of embeddings.

The tests run against the database in `backend/.env` but leave it clean. Every test user is on a reserved `@studypilot.test` domain and is deleted afterwards. Uploaded PDFs go to a temporary folder, and the LLM is replaced with a stub, so the suite makes no paid API calls.

Frontend checks:

```bash
cd frontend
npm run lint     # oxlint
npm run build
```

---

## Screenshots

> Screenshots coming soon. Add images to `docs/screenshots/` using the filenames below, then uncomment the image block in this section.

| View | File |
|---|---|
| Dashboard | `docs/screenshots/dashboard.png` |
| AI chat with side-by-side PDF citation viewer | `docs/screenshots/citation-viewer.png` |
| Subject workspace (summaries, quizzes, flashcards) | `docs/screenshots/subject-workspace.png` |
| Quiz review with bookmarks | `docs/screenshots/quiz-review.png` |
| Progress dashboard & Practice Topic | `docs/screenshots/progress.png` |
| Saved questions | `docs/screenshots/saved-questions.png` |
| Admin dashboard | `docs/screenshots/admin.png` |

<!--
![Dashboard](docs/screenshots/dashboard.png)
![AI chat with side-by-side PDF citation viewer](docs/screenshots/citation-viewer.png)
![Subject workspace](docs/screenshots/subject-workspace.png)
![Quiz review with bookmarks](docs/screenshots/quiz-review.png)
![Progress dashboard and Practice Topic](docs/screenshots/progress.png)
![Saved questions](docs/screenshots/saved-questions.png)
![Admin dashboard](docs/screenshots/admin.png)
-->

---

## Author

**Wethum Lansakara** — [GitHub](https://github.com/wethumlansakara) · [LinkedIn](https://www.linkedin.com/in/wethum-lansakara/)
