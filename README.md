<div align="center">

# StudyPilot AI

**Turn your lecture PDFs into a private AI tutor, a spaced-repetition schedule and a practice exam.**

[![CI](https://github.com/wethumlansakara/StudyPilot-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/wethumlansakara/StudyPilot-AI/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Tests](https://img.shields.io/badge/backend_tests-88-brightgreen?logo=pytest&logoColor=white)

[Screenshots](#screenshots) · [Features](#key-features) · [Engineering](#engineering-highlights) · [Tech stack](#tech-stack) · [Architecture](#architecture) · [Getting started](#getting-started) · [Testing](#testing--ci) · [Roadmap](#roadmap)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/tutor-dark.webp">
  <img src="docs/screenshots/tutor-light.webp" alt="The AI tutor explains the work-energy theorem with a formula and numbered sources. Beside it, the cited PDF page is open with the passage highlighted." width="100%">
</picture>

<em>Ask a question, get an answer from your own lectures, and see the exact passage it came from.</em>

</div>

## What it does

Students have the lecture PDFs. What's hard is turning them into something to study from, and trusting an AI not to make things up. StudyPilot tackles both:

1. **Upload** your lectures. They're read, split and indexed by subject.
2. **Ask** anything, and check each answer against the page it cites.
3. **Remember** it with flashcards that come back just when they're due.
4. **Prove** it with quizzes and timed exams that lean towards your weak topics.

Embeddings are computed on your own server. Answers are written by an LLM through [OpenRouter](https://openrouter.ai/), using free models by default.

## Screenshots

| | Light | Dark |
|:---:|:---:|:---:|
| **Dashboard** | <img src="docs/screenshots/dashboard-light.webp" alt="Dashboard in light mode" width="100%"> | <img src="docs/screenshots/dashboard-dark.webp" alt="Dashboard in dark mode" width="100%"> |
| **Learning path** | <img src="docs/screenshots/subject-light.webp" alt="Learning path of a subject in light mode" width="100%"> | <img src="docs/screenshots/subject-dark.webp" alt="Learning path of a subject in dark mode" width="100%"> |
| **Progress** | <img src="docs/screenshots/progress-light.webp" alt="Mastery map in light mode" width="100%"> | <img src="docs/screenshots/progress-dark.webp" alt="Mastery map in dark mode" width="100%"> |

<div align="center">

**On a phone**

<img src="docs/screenshots/mobile-dashboard.webp" alt="Dashboard on a phone" width="240">
&nbsp;
<img src="docs/screenshots/mobile-tutor.webp" alt="AI tutor on a phone" width="240">
&nbsp;
<img src="docs/screenshots/mobile-review.webp" alt="Daily review on a phone" width="240">

<sub>Real captures of the running app, using a demo account and made-up lecture notes.</sub>

</div>

## Key features

### AI study pipeline and RAG tutor

- **Streaming answers** over server-sent events, drawn only from your own material: one PDF, one subject, or everything.
- **Inline citations.** Each `[1]` opens the PDF page it came from, with the passage highlighted. Pages are rendered by PyMuPDF.
- **Chats that stay.** Conversations are kept in your browser, so they survive a reload, and an answer keeps going while you visit another page.
- **Maths that looks like maths.** KaTeX renders formulas in answers, summaries, quizzes and cards.
- **Summaries**, short or detailed, of one PDF or a whole subject. Long material is condensed in stages to fit the model.
- **Multi-PDF uploads** with a result for each file. A PDF can be moved to another subject at any time.

### Active learning and assessment

- **Learning paths.** Each subject is five steps: lectures, summary, flashcards, quiz, exam. A step is ticked off by what you did, not by opening a page.
- **Spaced repetition (SM-2)** for every card, with one **Daily review** across all decks, up to 30 cards a session.
- **Quizzes** that mix multiple choice with written answers. You mark your own written answers against a model answer, and that counts in your score.
- **Exam mode** with 5 to 25 questions that favour topics you score below 70% on. With a time limit set, the server keeps the clock, the screen stays awake where the browser allows it, the background holds still, and leaving asks first.
- **Saved questions** from chats and quizzes, with a **Test me** mode that turns them into cards.
- **Background generation.** Keep studying while a quiz, summary or deck is written. A small tray tells you when it's ready.
- **Mastery map** of your accuracy by subject and topic. One click on a topic builds a practice quiz for it.

### Spatial interface

- **Open, borderless canvas** with a frosted-glass sidebar and an active marker that slides between pages.
- **Living background** written in WebGL: pale silk by day, aurora by night. It rests on devices that can't keep up.
- **Orbital mastery centrepiece**, a 3D scene of rotating glass halos around your quiz score.
- **Scroll-driven motion:** a textbook that opens as you scroll the landing page, and a dashboard that recedes as you move down it.
- **Light and dark themes**, layouts for phone, tablet and desktop, and support for reduced motion.
- **Keyboard first.** Press `?` for every shortcut, or `Ctrl` `K` to search.

### Accounts and security

- JWT sessions, Argon2 password hashing, and ownership checks on every query.
- An admin panel that needs two things: an email on the server's allowlist, and rights granted from the command line.

## Engineering highlights

- **Citations you can check.** The model sees numbered passages and cites them as `[n]`. The app maps each number back to a page and finds the passage's position on it, so the highlight sits on the real text.
- **Free models, handled carefully.** If the main model is rate-limited, down or too slow, the request is retried once on a fallback. Generated quizzes are parsed tolerantly, then checked before they're saved.
- **Exams timed by the server.** It owns the clock, hides the questions until you start, and accepts one hand-in per start. Closing the tab doesn't stop the time.
- **Work that outlives the page.** Chats and generation jobs live outside the React tree, so moving between pages doesn't cancel them.
- **3D that stays out of the way.** Three.js and KaTeX are separate downloads, fetched only when a page needs them. Without WebGL, or with reduced motion, a still version takes over.
- **No PyTorch.** Embeddings run on ONNX Runtime, which keeps the install small.

## Tech stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 8, React Router 7, TanStack Query 5, Tailwind CSS 4 |
| **Motion and 3D** | Framer Motion, Three.js, React Three Fiber, drei, WebGL 2 shaders |
| **Content** | react-markdown, remark-gfm, remark-math, rehype-katex, KaTeX |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic 2, HTTPX |
| **Database** | PostgreSQL 17 with pgvector (Docker and CI), psycopg 3 with a connection pool |
| **AI / ML** | `all-MiniLM-L6-v2` embeddings (384 dimensions) through fastembed and ONNX Runtime; LLMs through OpenRouter, with a fallback model |
| **PDF** | PyMuPDF for text, page images and highlights; Pillow |
| **Security** | PyJWT, pwdlib with Argon2 |
| **DevOps and testing** | Docker Compose, Nginx, GitHub Actions, pytest, oxlint |

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        UI["React app"]
    end

    subgraph Server["FastAPI"]
        API["Routes + auth"]
        RAG["Chunking · retrieval · prompts"]
        EMB["fastembed<br/>MiniLM, local"]
        PDF["PyMuPDF<br/>text · page images"]
    end

    DB[("PostgreSQL<br/>+ pgvector")]
    FILES[("PDF files<br/>on disk")]
    LLM["OpenRouter LLM"]

    UI -- "JSON · SSE" --> API
    API --> RAG
    API --> PDF
    API --> DB
    RAG --> EMB
    RAG -- "cosine search" --> DB
    RAG --> LLM
    PDF --> FILES
```

**When you upload:** text is extracted page by page, split into 1,000-character chunks with a 200-character overlap, embedded locally, and stored in PostgreSQL. The original PDF stays on disk.

**When you ask:** the question is embedded and compared with your own chunks only. The closest passages go to the LLM as numbered sources, the answer streams back, and each `[n]` links to its page.

**When you generate:** summaries, quizzes, exams and flashcards use the same chunks. Quiz and card output is checked before it's saved.

### Project structure

```
StudyPilot-AI/
├── .github/workflows/ci.yml   # Tests, lint and build
├── backend/
│   ├── main.py                # API routes, RAG pipeline, prompts
│   ├── database.py            # Schema and all SQL
│   ├── study.py               # SM-2 scheduling and streak rules
│   ├── auth.py                # JWT and password hashing
│   ├── storage.py             # PDF files on disk
│   ├── grant_admin.py         # Gives an account admin rights
│   └── tests/                 # pytest suite
├── frontend/
│   └── src/
│       ├── api/               # Requests and TanStack Query hooks
│       ├── components/        # shell, dashboard, cards, charts, three, ui…
│       ├── lib/               # Chats, background jobs, citations, maths…
│       ├── pages/             # One file per route
│       └── theme/             # Light and dark mode
├── docker-compose.yml         # Database, backend and frontend
└── start.bat / stop.bat       # Windows shortcuts for local development
```

<details>
<summary><strong>API overview</strong></summary>

<br>

Everything except `/`, `/health`, `/auth/register` and `/auth/login` needs an `Authorization: Bearer <token>` header. With the backend running locally, interactive docs are at `http://localhost:8000/docs`.

| Area | Endpoints |
|---|---|
| Account | `POST /auth/register` · `POST /auth/login` · `GET` `PATCH` `DELETE /auth/me` · `POST /auth/password` |
| Subjects | `GET` `POST /subjects` · `GET` `PATCH` `DELETE /subjects/{id}` |
| Documents | `POST /upload-pdf` · `GET` `DELETE /documents` · `PATCH` `DELETE /documents/{id}` |
| Pages | `GET /documents/{id}/file` · `GET /documents/{id}/pages/{n}` · `GET /documents/{id}/pages/{n}/image` · `POST /documents/{id}/pages/{n}/highlight` |
| Tutor | `POST /ask` · `POST /ask/stream` · `POST /search` |
| Summaries | `POST /summarize` · `GET /summaries` · `GET` `DELETE /summaries/{id}` |
| Quizzes and exams | `GET` `POST /quizzes` · `POST /exam` · `GET` `DELETE /quizzes/{id}` · `POST /quizzes/{id}/start` · `GET` `POST /quizzes/{id}/attempts` · `PATCH /quizzes/{id}/attempts/{attempt_id}/answers/{question_id}` |
| Flashcards | `GET` `POST /flashcards` · `GET` `DELETE /flashcards/{id}` · `PATCH /flashcards/{id}/cards/{card_id}` |
| Saved questions | `GET` `POST /saved-questions` · `DELETE /saved-questions/{id}` |
| Progress | `GET /progress` |
| Admin | `GET /admin/stats` · `GET /admin/users` · `DELETE /admin/users/{id}` |

</details>

## Getting started

AI features need an [OpenRouter](https://openrouter.ai/) API key. Everything else works without one.

```bash
git clone https://github.com/wethumlansakara/StudyPilot-AI.git
cd StudyPilot-AI
cp backend/.env.example backend/.env    # then set OPENROUTER_API_KEY
```

### Option 1: Docker Compose

The quickest way. You need [Docker](https://docs.docker.com/get-docker/) with Compose 2.24 or newer.

```bash
docker compose up --build
```

Open **http://localhost:8080**. The first start takes a few minutes while it builds the images and downloads the embedding model (about 90 MB, once).

- The database is set up for you, so the `DB_*` values in `backend/.env` are ignored. An empty `JWT_SECRET_KEY` is replaced by a random one.
- To use another port, set `WEB_PORT`.
- `docker compose down` keeps your data. Adding `-v` deletes it.

### Option 2: Local development

You need **Python 3.12+**, **Node.js 20.19+ or 22.12+**, and **PostgreSQL** with the [pgvector](https://github.com/pgvector/pgvector) extension.

**Backend**

Create an empty database called `studypilot`, then set at least `DB_PASSWORD` and `JWT_SECRET_KEY` in `backend/.env`. This prints a suitable secret:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

```bash
cd backend
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

The API runs on http://localhost:8000. Tables and indexes are created on the first start.

**Frontend**, in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**.

On Windows, once both are installed, `start.bat` starts the two servers and `stop.bat` stops them.

### Environment variables

**`backend/.env`**

| Variable | Default | Purpose |
|---|---|---|
| `OPENROUTER_API_KEY` | | Needed for AI features |
| `OPENROUTER_MODEL` | `google/gemma-4-26b-a4b-it:free` | Main model |
| `OPENROUTER_FALLBACK_MODEL` | `openrouter/free` | Tried once if the main model is unavailable |
| `OPENROUTER_TIMEOUT_SECONDS` | `60` | Timeout for each request |
| `DB_HOST` · `DB_PORT` | `localhost` · `5432` | Database address |
| `DB_NAME` · `DB_USER` | `studypilot` · `postgres` | Database and user |
| `DB_PASSWORD` | | Database password |
| `JWT_SECRET_KEY` | | Long random string that signs sessions |
| `JWT_ALGORITHM` | `HS256` | Signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | Session length |
| `ADMIN_EMAILS` | | Comma-separated admin allowlist |
| `ALLOWED_ORIGINS` | | Comma-separated website origins. Empty allows local development |
| `MAX_UPLOAD_MB` · `MAX_PDF_PAGES` | `20` · `200` | Upload limits |
| `MAX_QUESTION_LENGTH` | `2000` | Longest question, in characters |
| `DB_POOL_MIN_SIZE` · `DB_POOL_MAX_SIZE` | `1` · `10` | Connection pool size |
| `DB_POOL_TIMEOUT_SECONDS` | `30` | Longest wait for a connection |

**`frontend/.env`** (optional, copy it from `frontend/.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_URL` | Port 8000 of the host that served the page | Backend address |
| `VITE_MAX_UPLOAD_MB` | `20` | Keep in step with `MAX_UPLOAD_MB` |

**Making an admin:** add the email to `ADMIN_EMAILS`, restart the backend, register the account, then run this in `backend/`:

```bash
python grant_admin.py you@example.com
```

With Docker, run `docker compose run --rm backend python grant_admin.py you@example.com` from the repo root.

## Testing & CI

```bash
cd backend
pytest              # 88 tests

cd ../frontend
npm run lint        # oxlint
npm run build       # production build
```

The backend tests cover accounts, privacy between users, uploads and citations, quizzes and timed exams, SM-2 scheduling, streaming, and the fallback model. They need the database from `backend/.env`, and remove the test users they create. The LLM is stubbed, so no API key is needed.

[GitHub Actions](.github/workflows/ci.yml) runs on every push and pull request to `main`:

| Job | Checks |
|---|---|
| **backend** | `pytest` on Python 3.14 against a real PostgreSQL 17 + pgvector service |
| **frontend** | `npm ci`, lint and production build on Node 24 |

## Roadmap

Ideas, not promises:

- [ ] Password reset by email
- [ ] Signing out other devices after a password change
- [ ] Chat history that follows your account between devices
- [ ] OCR for scanned PDFs
- [ ] Flashcard export to Anki
- [ ] Automated frontend tests

## Author

**Wethum Lansakara**

[GitHub](https://github.com/wethumlansakara) · [LinkedIn](https://linkedin.com/in/wethum-lansakara)
