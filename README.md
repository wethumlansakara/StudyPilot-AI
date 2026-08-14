# StudyPilot AI

StudyPilot AI is an AI-powered study assistant. Upload your lecture PDFs and it turns them into an interactive study workspace — ask questions grounded in your own notes, generate summaries, practice quizzes, full exams, and flashcards, then track your progress and weak areas over time.

Built with a FastAPI + PostgreSQL/pgvector backend and a React + Vite frontend.

## Features

| Feature | Description |
|---|---|
| 📄 PDF Upload | Upload lecture PDFs — with or without organizing them into a subject first |
| 💬 AI Chat | Ask questions scoped to one document, one subject, or everything you've uploaded |
| 🔎 Source Citations | Every answer shows which file and page it came from |
| 📝 AI Summaries | Short or detailed summaries, per document or per subject |
| 🧠 Quiz Generator | Auto-generated MCQ + written questions, tagged by topic |
| 🎯 Exam Mode | A full practice exam that adaptively weights toward topics you've scored low on |
| 🃏 Flashcards | Flip-to-reveal Q/A decks with known/unknown tracking |
| 📈 Progress Dashboard | Quiz score history, per-subject breakdown, and weak-topic analysis |
| 📚 Subjects | Optional folders for organizing materials — never required for AI features |
| 🛡️ Admin Panel | Platform-wide usage stats, user list, and account management |
| 🌗 Dark / Light Theme | Full theme support, persisted across sessions |
| 📱 Responsive | Works across mobile, tablet, and desktop |

## Tech Stack

**Backend** — Python, FastAPI, PostgreSQL + [pgvector](https://github.com/pgvector/pgvector), PyMuPDF (PDF text extraction), [sentence-transformers](https://www.sbert.net/) (`all-MiniLM-L6-v2` embeddings), [OpenRouter](https://openrouter.ai/) (LLM calls), JWT auth (PyJWT + pwdlib/Argon2)

**Frontend** — React 19, Vite, React Router, Tailwind CSS v4, react-markdown, lucide-react

## Project Structure

```
StudyPilot-AI/
├── backend/          FastAPI app
│   ├── main.py        API routes
│   ├── database.py    All SQL / pgvector queries
│   ├── auth.py         JWT + password hashing
│   └── requirements.txt
└── frontend/         React app
    └── src/
        ├── pages/       Route-level pages
        ├── components/  Shared UI components
        ├── api/         Backend API client
        ├── theme/       Dark/light theme context
        └── config/      Site/profile config
```

## How It Works

PDFs are extracted with PyMuPDF, split into overlapping text chunks, embedded with a local `sentence-transformers` model, and stored in Postgres via `pgvector`. Questions are answered with retrieval-augmented generation: the question is embedded, the most similar chunks are retrieved (scoped to a document, a subject, or everything the user owns), and only that retrieved context is sent to the LLM — so answers stay grounded in what was actually uploaded, with page-level citations.

## Getting Started

### Prerequisites

- Python 3.10+
- Node.js 18+
- PostgreSQL with the `pgvector` extension available
- An [OpenRouter](https://openrouter.ai/) API key

### Backend

```bash
cd backend
python -m venv venv

# Windows
venv\Scripts\activate
# macOS/Linux
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env   # then fill in the values, see below
uvicorn main:app --reload
```

The API runs at `http://127.0.0.1:8000` (interactive docs at `/docs`). Database tables and the `pgvector` extension are created automatically on first startup.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The app runs at `http://localhost:5173`.

### Environment Variables

Set these in `backend/.env` (see `backend/.env.example`):

| Variable | Description |
|---|---|
| `OPENROUTER_API_KEY` | API key for OpenRouter, powers all AI features |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | PostgreSQL connection details |
| `JWT_SECRET_KEY` | Secret used to sign auth tokens — use a long random string |
| `JWT_ALGORITHM` | Defaults to `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | How long login sessions last |
| `ADMIN_EMAILS` | Comma-separated emails granted admin access (synced automatically on login/register) |
