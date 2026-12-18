# StudyPilot AI — Backend

FastAPI backend for [StudyPilot AI](../README.md). Handles authentication, PDF processing, embeddings/vector search (pgvector), and all AI features (chat, summaries, quizzes, exam mode, flashcards).

## Run locally

```bash
python -m venv venv

# Windows
venv\Scripts\activate
# macOS/Linux
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env   # fill in your values
uvicorn main:app --reload
```

API runs at `http://127.0.0.1:8000`. Interactive docs: `http://127.0.0.1:8000/docs`.

Database tables and the `pgvector` extension are created automatically on startup — no manual migration step needed.

## Files

| File | Purpose |
|---|---|
| `main.py` | All API routes |
| `database.py` | All SQL queries and pgvector logic |
| `study.py` | Flashcard scheduling (SM-2) and streak rules |
| `auth.py` | JWT tokens + Argon2 password hashing |
| `grant_admin.py` | Gives an existing account admin rights |
| `.env.example` | Template for required environment variables |

See the [root README](../README.md) for the full environment variable reference and overall architecture.
