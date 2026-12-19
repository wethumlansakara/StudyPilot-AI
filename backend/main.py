from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, StreamingResponse

from fastapi import (
    FastAPI,
    UploadFile,
    File,
    HTTPException,
    Depends,
    Header
)

from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from pydantic import BaseModel, Field
from contextlib import aclosing, asynccontextmanager, contextmanager
from datetime import datetime, timedelta, timezone, tzinfo
from zoneinfo import ZoneInfo
from typing import Literal
from pathlib import Path
from dotenv import load_dotenv

import asyncio
import pymupdf
import json
import logging
import re
import os
import threading
import httpx
import numpy as np

# Windows without Developer Mode can't symlink in the model cache;
# huggingface_hub copies instead and warns once - silence that.
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

from fastembed import TextEmbedding


# ============================================================
# AUTHENTICATION
# ============================================================

from auth import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    ADMIN_EMAILS,
    hash_password,
    verify_password,
    create_access_token,
    get_current_user_id
)


# ============================================================
# DATABASE
# ============================================================

from database import (
    ConflictError,
    close_pool,
    init_database,
    save_document,
    search_chunks,
    get_documents,
    delete_document,
    clear_database,
    create_user,
    get_user_by_email,
    get_user_by_id,
    create_subject,
    get_subjects,
    get_subject,
    update_subject,
    delete_subject,
    get_document,
    move_document,
    get_document_chunks,
    get_subject_chunks,
    save_summary,
    get_summaries,
    get_summary,
    delete_summary,
    create_quiz,
    get_quiz,
    get_quiz_questions,
    start_quiz,
    get_quizzes,
    delete_quiz,
    save_quiz_attempt,
    get_quiz_attempts,
    mark_written_answer,
    create_flashcard_deck,
    get_flashcard_deck,
    get_flashcards,
    get_flashcard_decks,
    delete_flashcard_deck,
    review_flashcard,
    record_activity,
    get_activity,
    sync_admin_flag,
    get_admin_stats,
    get_all_users,
    get_progress_overview,
    get_recent_quiz_attempts,
    get_subject_score_breakdown,
    get_weak_topics,
    get_user_password_hash,
    update_user_name,
    update_user_password,
    delete_user,
    save_question,
    get_saved_questions,
    delete_saved_question,
    set_document_file_path,
    get_document_page_chunks,
    get_subject_document_ids
)


# ============================================================
# PDF FILE STORAGE
# ============================================================

import storage


# ============================================================
# STUDY RULES
# ============================================================

from study import current_streak, end_of_day, longest_streak


# ============================================================
# ENVIRONMENT
# ============================================================

load_dotenv()

# Full details of every failure go here; API responses only carry a
# short message that is safe to show.
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s"
)

# One INFO line per LLM request, and the pool's own housekeeping
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("psycopg.pool").setLevel(logging.WARNING)

logger = logging.getLogger("studypilot")

OPENROUTER_API_KEY = os.getenv(
    "OPENROUTER_API_KEY"
)

if not OPENROUTER_API_KEY:
    print(
        "WARNING: OPENROUTER_API_KEY "
        "was not found."
    )

# Free OpenRouter models - no extra API key needed. If the primary
# model is rate-limited, overloaded or withdrawn from the free tier,
# requests retry once on the fallback (OpenRouter's auto-router,
# which picks any currently available free model).
OPENROUTER_MODEL = (
    os.getenv("OPENROUTER_MODEL", "").strip()
    or "google/gemma-4-26b-a4b-it:free"
)

OPENROUTER_FALLBACK_MODEL = (
    os.getenv("OPENROUTER_FALLBACK_MODEL", "").strip()
    or "openrouter/free"
)

OPENROUTER_TIMEOUT_SECONDS = float(
    os.getenv("OPENROUTER_TIMEOUT_SECONDS", "60")
)

# Character budgets for summarization (rough proxy for token
# budget, kept conservative so any free model's context fits).
SUMMARY_SINGLE_PASS_CHAR_LIMIT = 12000
SUMMARY_BATCH_CHAR_LIMIT = 12000


# ============================================================
# UPLOAD AND INPUT LIMITS
# ============================================================

MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "20"))
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024
MAX_PDF_PAGES = int(os.getenv("MAX_PDF_PAGES", "200"))
MAX_QUESTION_LENGTH = int(os.getenv("MAX_QUESTION_LENGTH", "2000"))

# Follow-up questions: how much of the conversation the AI is shown.
# Older messages are dropped and long ones shortened.
MAX_HISTORY_MESSAGES = 6
MAX_HISTORY_MESSAGE_CHARS = 4_000

# Passages at least this similar are about the question. A follow-up
# like "explain that more simply" scores below 0.2 by itself.
RELATED_SIMILARITY = 0.35

MAX_FILENAME_LENGTH = 255
MAX_ANSWER_LENGTH = 10_000
MAX_SAVED_QUESTION_LENGTH = 5_000
MAX_SAVED_ANSWER_LENGTH = 50_000

# Whole request bodies. An upload gets a little extra for the
# multipart wrapping around the file itself.
MAX_UPLOAD_BODY_BYTES = MAX_UPLOAD_BYTES + 64 * 1024
MAX_JSON_BODY_BYTES = 1024 * 1024

UPLOAD_TOO_LARGE = (
    f"This PDF is too large. The maximum size is {MAX_UPLOAD_MB} MB."
)


# ============================================================
# FASTAPI
# ============================================================

@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    close_pool()


app = FastAPI(
    lifespan=lifespan,
    title="StudyPilot AI API",
    description=(
        "AI-powered study and "
        "exam preparation assistant"
    ),
    version="2.4.0"
)

# ============================================================
# REQUEST GUARD
# ============================================================

class RequestGuard:
    """
    Stops oversized request bodies before they are parsed, and turns
    unexpected errors into a plain JSON 500 (details are only logged).
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):

        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        is_upload = scope["path"] == "/upload-pdf"
        limit = MAX_UPLOAD_BODY_BYTES if is_upload else MAX_JSON_BODY_BYTES
        message = UPLOAD_TOO_LARGE if is_upload else "This request is too large."

        declared = dict(scope["headers"]).get(b"content-length", b"")

        if declared.isdigit() and int(declared) > limit:
            await JSONResponse(
                {"detail": message},
                status_code=413
            )(scope, receive, send)
            return

        received = 0
        started = False

        # Content-Length can be missing (chunked), so count as well
        async def limited_receive():
            nonlocal received

            event = await receive()
            received += len(event.get("body", b""))

            if received > limit:
                raise HTTPException(status_code=413, detail=message)

            return event

        async def tracked_send(event):
            nonlocal started

            started = started or event["type"] == "http.response.start"
            await send(event)

        try:
            await self.app(scope, limited_receive, tracked_send)

        except Exception:
            logger.exception(
                "Unhandled error in %s %s", scope["method"], scope["path"]
            )

            if started:
                raise

            await JSONResponse(
                {"detail": "Something went wrong on our side. Please try again."},
                status_code=500
            )(scope, receive, send)


# Added before CORS, so CORS wraps it and browsers can read its errors
app.add_middleware(RequestGuard)


@app.exception_handler(RequestValidationError)
async def invalid_request(_request, error: RequestValidationError):
    """
    Describe the first invalid field in one readable sentence.
    """

    problem = error.errors()[0]
    field = str(problem["loc"][-1]).replace("_", " ").capitalize()

    if problem["type"] in ("string_too_long", "too_long"):
        unit = "characters" if problem["type"] == "string_too_long" else "items"

        return JSONResponse(
            {
                "detail": (
                    f"{field} is too long (maximum "
                    f"{problem['ctx']['max_length']:,} {unit})."
                )
            },
            status_code=400
        )

    return JSONResponse(
        {"detail": f"{field}: {problem['msg']}"},
        status_code=422
    )


# ============================================================
# CORS - FRONTEND CONNECTION
# ============================================================

# Comma-separated origins, e.g. https://studypilot.example.com
ALLOWED_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv("ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]

# Same-WiFi phone/tablet access to the local dev server, on whatever
# private IP the router currently gives this PC.
LOCAL_NETWORK_ORIGINS = (
    r"http://(192\.168|10|172\.(1[6-9]|2\d|3[01]))"
    r"(\.\d{1,3}){2,3}:5173"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS or [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    # Development default only: an explicit list is used as it is
    allow_origin_regex=None if ALLOWED_ORIGINS else LOCAL_NETWORK_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================
# INITIALIZE DATABASE
# ============================================================

print(
    "Initializing StudyPilot PostgreSQL database..."
)

try:

    init_database()

    print(
        "PostgreSQL database initialized successfully!"
    )

except Exception as e:

    print(
        f"Database initialization error: {e}"
    )

    raise


# ============================================================
# EMBEDDING MODEL
# ============================================================

# all-MiniLM-L6-v2 through fastembed's ONNX runtime: the same
# 384-dim, normalised vectors as the sentence-transformers version
# (so existing pgvector rows stay valid), without loading PyTorch.

EMBEDDING_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
EMBEDDING_DIMENSIONS = 384

# Kept beside the app rather than in the OS temp folder, which can
# be cleared and would force a re-download at startup.
EMBEDDING_CACHE_DIR = os.getenv(
    "FASTEMBED_CACHE_DIR",
    str(Path(__file__).resolve().parent / ".fastembed_cache")
)

print(
    "Loading embedding model..."
)

embedding_model = TextEmbedding(
    model_name=EMBEDDING_MODEL_NAME,
    cache_dir=EMBEDDING_CACHE_DIR
)

print(
    "Embedding model loaded successfully!"
)


def embed_texts(
    texts: list[str]
) -> np.ndarray:
    """
    Embed a batch of texts into an (n, 384) array of unit vectors.
    """

    vectors = np.array(
        list(embedding_model.embed(texts)),
        dtype=np.float32
    )

    # fastembed already normalises this model; kept explicit so
    # cosine search never depends on that default.
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)

    return vectors / np.where(norms == 0, 1, norms)


def embed_text(
    text: str
) -> np.ndarray:
    """
    Embed a single text into a 384-dim unit vector.
    """

    return embed_texts([text])[0]


# ============================================================
# REQUEST MODELS
# ============================================================

class RegisterRequest(BaseModel):
    name: str = Field(max_length=150)
    email: str = Field(max_length=255)
    password: str = Field(max_length=256)


class LoginRequest(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(max_length=1024)


class DeleteAccountRequest(BaseModel):
    password: str = Field(max_length=1024)


class UpdateNameRequest(BaseModel):
    name: str = Field(max_length=150)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(max_length=1024)
    new_password: str = Field(max_length=256)


class MoveDocumentRequest(BaseModel):
    # None takes it out of its subject
    subject_id: int | None


class HighlightRequest(BaseModel):
    text: str = Field(max_length=5000)


class SubjectRequest(BaseModel):
    name: str = Field(max_length=255)
    description: str | None = Field(default=None, max_length=2000)


class SearchRequest(BaseModel):
    question: str = Field(max_length=MAX_QUESTION_LENGTH)
    subject_id: int
    top_k: int = 3


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_SAVED_ANSWER_LENGTH)


class AskRequest(BaseModel):
    question: str = Field(max_length=MAX_QUESTION_LENGTH)
    subject_id: int | None = None
    document_id: int | None = None
    top_k: int = 3
    # The conversation so far, oldest first, without this question
    history: list[ChatMessage] = Field(default_factory=list, max_length=50)


class SummaryRequest(BaseModel):
    subject_id: int
    document_id: int | None = None
    summary_type: str = "short"


class QuizRequest(BaseModel):
    subject_id: int
    document_id: int | None = None
    title: str | None = Field(default=None, max_length=200)
    num_mcq: int = 5
    num_written: int = 2
    # Weak topic to drill: every question targets it
    focus_topic: str | None = None


class QuizAnswerItem(BaseModel):
    question_id: int
    answer: str = Field(default="", max_length=MAX_ANSWER_LENGTH)


class QuizAttemptRequest(BaseModel):
    answers: list[QuizAnswerItem] = Field(max_length=100)


class SelfMarkRequest(BaseModel):
    # None takes the mark back
    is_correct: bool | None


class FlashcardRequest(BaseModel):
    subject_id: int
    document_id: int | None = None
    title: str | None = Field(default=None, max_length=200)
    num_cards: int = 10


class FlashcardStatusRequest(BaseModel):
    is_known: bool


class ExamRequest(BaseModel):
    subject_id: int
    num_questions: int = 15
    # Leave it out for an exam without a clock
    time_limit_minutes: int | None = Field(default=None, ge=1, le=180)


class SavedQuestionCitation(BaseModel):
    filename: str = Field(max_length=MAX_FILENAME_LENGTH)
    page: int
    # What the source viewer needs to open the PDF again. Optional:
    # bookmarks saved before these were kept don't have them.
    document_id: int | None = None
    snippet: str | None = Field(default=None, max_length=5000)


class SavedQuestionRequest(BaseModel):
    subject_id: int | None = None
    source_type: Literal["ai_chat", "quiz"] = "ai_chat"
    question: str = Field(max_length=MAX_SAVED_QUESTION_LENGTH)
    answer: str = Field(max_length=MAX_SAVED_ANSWER_LENGTH)
    citations: list[SavedQuestionCitation] | None = Field(
        default=None,
        max_length=50
    )


# ============================================================
# THE STUDENT'S DAY
# ============================================================

def get_timezone(
    x_timezone: str | None = Header(default=None)
) -> tzinfo:
    """
    The browser's time zone, e.g. "Asia/Colombo", so "today" is the
    student's own day. UTC if it is missing or unknown.
    """

    try:
        return ZoneInfo(x_timezone) if x_timezone else timezone.utc

    # Unknown names, malformed ones, and folders such as "Asia"
    except (KeyError, ValueError, OSError):
        return timezone.utc


def log_activity(
    user_id: int,
    event_type: str,
    user_timezone: tzinfo
) -> None:
    """
    Count a study event towards the streak. The studying itself has
    already worked, so a failure here is logged and not reported.
    """

    try:
        record_activity(
            user_id=user_id,
            activity_date=datetime.now(user_timezone).date(),
            event_type=event_type
        )

    except Exception:
        logger.exception("Could not record %s activity", event_type)


def activity_summary(
    user_id: int,
    user_timezone: tzinfo
) -> dict:
    """
    Streak, today's study events and the number of events per day.
    """

    today = datetime.now(user_timezone).date()
    per_day = {}
    today_counts = {
        "pdf_upload": 0,
        "quiz_attempt": 0,
        "flashcard_review": 0,
        "ai_question": 0
    }

    for row in get_activity(user_id):
        day = row["activity_date"]
        per_day[day] = per_day.get(day, 0) + row["event_count"]

        if day == today:
            today_counts[row["event_type"]] = row["event_count"]

    return {
        "current_streak": current_streak(set(per_day), today),
        "longest_streak": longest_streak(set(per_day)),
        "studied_today": today in per_day,
        "today": today_counts,
        "days": [
            {"date": day, "count": count}
            for day, count in per_day.items()
        ]
    }


# ============================================================
# HOME
# ============================================================

@app.get("/")
def home():

    return {
        "message":
            "StudyPilot AI backend is running 🚀",

        "version":
            "2.4.0",

        "database":
            "PostgreSQL + pgvector",

        "authentication":
            "JWT",

        "multi_user":
            True,

        "subjects":
            True
    }


# ============================================================
# HEALTH CHECK
# ============================================================

@app.get("/health")
def health_check():

    return {
        "status":
            "healthy",

        "database":
            "PostgreSQL",

        "vector_database":
            "pgvector",

        "authentication":
            "JWT",

        "embedding_model":
            f"{EMBEDDING_MODEL_NAME} (fastembed ONNX)",

        "embedding_dimensions":
            EMBEDDING_DIMENSIONS,

        "openrouter_configured":
            bool(
                OPENROUTER_API_KEY
            ),

        "llm_model":
            OPENROUTER_MODEL,

        "llm_fallback_model":
            OPENROUTER_FALLBACK_MODEL
    }


# ============================================================
# REGISTER USER
# ============================================================

@app.post("/auth/register")
def register_user(
    request: RegisterRequest
):

    name = request.name.strip()

    email = (
        request.email
        .strip()
        .lower()
    )

    password = request.password


    # --------------------------------------------------------
    # Validate name
    # --------------------------------------------------------

    if not name:

        raise HTTPException(
            status_code=400,
            detail="Name cannot be empty."
        )


    # --------------------------------------------------------
    # Validate email
    # --------------------------------------------------------

    if not email:

        raise HTTPException(
            status_code=400,
            detail="Email cannot be empty."
        )


    if "@" not in email:

        raise HTTPException(
            status_code=400,
            detail="Please enter a valid email address."
        )


    # --------------------------------------------------------
    # Validate password
    # --------------------------------------------------------

    if len(password) < 8:

        raise HTTPException(
            status_code=400,
            detail=(
                "Password must be at least "
                "8 characters long."
            )
        )


    try:

        # ----------------------------------------------------
        # Hash password
        # ----------------------------------------------------

        password_hash = hash_password(
            password
        )


        # ----------------------------------------------------
        # Create user
        # ----------------------------------------------------

        user = create_user(
            name=name,
            email=email,
            password_hash=password_hash
        )


        # ----------------------------------------------------
        # Generate JWT
        # ----------------------------------------------------

        access_token = create_access_token(
            user_id=user["id"],
            email=user["email"]
        )


        return {
            "message":
                "Account created successfully",

            "user": {
                "id":
                    user["id"],

                "name":
                    user["name"],

                "email":
                    user["email"],

                "is_admin":
                    user["is_admin"]
            },

            "access_token":
                access_token,

            "token_type":
                "bearer"
        }


    except ConflictError as e:

        raise HTTPException(
            status_code=409,
            detail=str(e)
        )


    except Exception:

        logger.exception("Could not create account")

        raise HTTPException(
            status_code=500,
            detail="Could not create account. Please try again."
        )


# ============================================================
# LOGIN USER
# ============================================================

@app.post("/auth/login")
def login_user(
    request: LoginRequest
):

    email = (
        request.email
        .strip()
        .lower()
    )


    user = get_user_by_email(
        email
    )


    if not user:

        raise HTTPException(
            status_code=401,
            detail="Invalid email or password."
        )


    password_valid = verify_password(
        request.password,
        user["password_hash"]
    )


    if not password_valid:

        raise HTTPException(
            status_code=401,
            detail="Invalid email or password."
        )


    # ------------------------------------------------------------
    # Removing an email from ADMIN_EMAILS revokes admin rights here.
    # Logging in never grants them: that takes grant_admin.py, since
    # nothing proves who registered an allowlisted address.
    # ------------------------------------------------------------

    if user["is_admin"] and email not in ADMIN_EMAILS:

        sync_admin_flag(
            user_id=user["id"],
            should_be_admin=False
        )

        user["is_admin"] = False


    access_token = create_access_token(
        user_id=user["id"],
        email=user["email"]
    )


    return {
        "message":
            "Login successful",

        "user": {
            "id":
                user["id"],

            "name":
                user["name"],

            "email":
                user["email"],

            "is_admin":
                user["is_admin"]
        },

        "access_token":
            access_token,

        "token_type":
            "bearer"
    }


# ============================================================
# CURRENT AUTHENTICATED USER
# ============================================================

@app.get("/auth/me")
def get_me(
    user_id: int = Depends(
        get_current_user_id
    )
):

    user = get_user_by_id(
        user_id
    )


    if not user:

        raise HTTPException(
            status_code=404,
            detail="User not found."
        )


    return {
        "id":
            user["id"],

        "name":
            user["name"],

        "email":
            user["email"],

        "is_admin":
            user["is_admin"],

        "created_at":
            user["created_at"]
    }


# ============================================================
# CHANGE MY NAME OR PASSWORD - PROTECTED
# ============================================================

@app.patch("/auth/me")
def rename_me(
    request: UpdateNameRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    name = request.name.strip()

    if not name:
        raise HTTPException(
            status_code=400,
            detail="Name cannot be empty."
        )

    user = update_user_name(user_id, name)

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found."
        )

    return user


@app.post("/auth/password")
def change_my_password(
    request: ChangePasswordRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    password_hash = get_user_password_hash(user_id)

    if not password_hash:
        raise HTTPException(
            status_code=404,
            detail="User not found."
        )

    if not verify_password(request.current_password, password_hash):
        raise HTTPException(
            status_code=401,
            detail="Incorrect password."
        )

    if len(request.new_password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 8 characters long."
        )

    update_user_password(user_id, hash_password(request.new_password))

    return {
        "message": "Your password has been changed."
    }


# ============================================================
# DELETE MY OWN ACCOUNT - PROTECTED
# ============================================================

@app.delete("/auth/me")
def delete_my_account(
    request: DeleteAccountRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    password_hash = get_user_password_hash(user_id)

    if not password_hash:
        raise HTTPException(
            status_code=404,
            detail="User not found."
        )

    if not verify_password(request.password, password_hash):
        raise HTTPException(
            status_code=401,
            detail="Incorrect password."
        )

    delete_user(user_id)
    storage.delete_user_files(user_id)

    return {
        "message": "Your account has been permanently deleted."
    }


# ============================================================
# REQUIRE ADMIN
# ============================================================

def require_admin(
    user_id: int = Depends(
        get_current_user_id
    )
) -> int:

    user = get_user_by_id(user_id)

    if not user or not user["is_admin"]:
        raise HTTPException(
            status_code=403,
            detail="Admin access required."
        )

    return user_id


# ============================================================
# ADMIN: PLATFORM STATS
# ============================================================

@app.get("/admin/stats")
def admin_stats(
    _admin_id: int = Depends(
        require_admin
    )
):

    try:

        return get_admin_stats()

    except Exception:

        logger.exception("Could not retrieve platform stats")

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve platform stats. Please try again."
        )


# ============================================================
# ADMIN: LIST ALL USERS
# ============================================================

@app.get("/admin/users")
def admin_list_users(
    _admin_id: int = Depends(
        require_admin
    )
):

    try:

        users = get_all_users()

        return {
            "total_users": len(users),
            "users": users
        }

    except Exception:

        logger.exception("Could not retrieve users")

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve users. Please try again."
        )


# ============================================================
# ADMIN: DELETE A USER ACCOUNT
# ============================================================

@app.delete("/admin/users/{user_id}")
def admin_delete_user(
    user_id: int,
    admin_id: int = Depends(
        require_admin
    )
):

    if user_id == admin_id:
        raise HTTPException(
            status_code=400,
            detail=(
                "You can't delete your own account from here. "
                "Use your profile page instead."
            )
        )

    try:

        deleted = delete_user(user_id)

        if not deleted:
            raise HTTPException(
                status_code=404,
                detail="User not found."
            )

        storage.delete_user_files(user_id)

        return {
            "message": "User account deleted successfully",
            "user_id": user_id
        }

    except HTTPException:
        raise

    except Exception:

        logger.exception("Could not delete user")

        raise HTTPException(
            status_code=500,
            detail="Could not delete user. Please try again."
        )


# ============================================================
# CREATE SUBJECT
# ============================================================

@app.post("/subjects")
def add_subject(
    request: SubjectRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    name = request.name.strip()


    if not name:

        raise HTTPException(
            status_code=400,
            detail="Subject name cannot be empty."
        )


    try:

        subject = create_subject(
            user_id=user_id,
            name=name,
            description=request.description
        )


        return {
            "message":
                "Subject created successfully",

            "subject":
                subject
        }


    except ConflictError as e:

        raise HTTPException(
            status_code=409,
            detail=str(e)
        )


    except Exception:

        logger.exception("Could not create subject")

        raise HTTPException(
            status_code=500,
            detail="Could not create subject. Please try again."
        )


# ============================================================
# LIST MY SUBJECTS
# ============================================================

@app.get("/subjects")
def list_subjects(
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        subjects = get_subjects(
            user_id
        )


        return {
            "total_subjects":
                len(subjects),

            "subjects":
                subjects
        }


    except Exception:

        logger.exception("Could not retrieve subjects")

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve subjects. Please try again."
        )


# ============================================================
# GET ONE SUBJECT
# ============================================================

@app.get("/subjects/{subject_id}")
def view_subject(
    subject_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        subject = get_subject(
            subject_id=subject_id,
            user_id=user_id
        )


        if not subject:

            raise HTTPException(
                status_code=404,
                detail="Subject not found."
            )


        return {
            "subject":
                subject
        }


    except HTTPException:

        raise


    except Exception:

        logger.exception("Could not retrieve subject")

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve subject. Please try again."
        )


# ============================================================
# UPDATE SUBJECT
# ============================================================

@app.patch("/subjects/{subject_id}")
def edit_subject(
    subject_id: int,
    request: SubjectRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    name = request.name.strip()


    if not name:

        raise HTTPException(
            status_code=400,
            detail="Subject name cannot be empty."
        )


    try:

        subject = update_subject(
            subject_id=subject_id,
            user_id=user_id,
            name=name,
            description=request.description
        )


        if not subject:

            raise HTTPException(
                status_code=404,
                detail="Subject not found."
            )


        return {
            "message":
                "Subject updated successfully",

            "subject":
                subject
        }


    except HTTPException:

        raise


    except ConflictError as e:

        raise HTTPException(
            status_code=409,
            detail=str(e)
        )


    except Exception:

        logger.exception("Could not update subject")

        raise HTTPException(
            status_code=500,
            detail="Could not update subject. Please try again."
        )


# ============================================================
# DELETE SUBJECT
# ============================================================

@app.delete("/subjects/{subject_id}")
def remove_subject(
    subject_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        # Collected first: the subject's documents are removed by
        # ON DELETE CASCADE, so their ids are gone afterwards.
        document_ids = get_subject_document_ids(
            subject_id=subject_id,
            user_id=user_id
        )

        deleted = delete_subject(
            subject_id=subject_id,
            user_id=user_id
        )


        if not deleted:

            raise HTTPException(
                status_code=404,
                detail=(
                    "Subject not found or you do not "
                    "have permission to delete it."
                )
            )


        for document_id in document_ids:
            storage.delete_document_file(user_id, document_id)


        return {
            "message":
                "Subject deleted successfully",

            "subject_id":
                subject_id
        }


    except HTTPException:

        raise


    except Exception:

        logger.exception("Could not delete subject")

        raise HTTPException(
            status_code=500,
            detail="Could not delete subject. Please try again."
        )


# ============================================================
# CLEAN PDF TEXT
# ============================================================

def clean_text(
    text: str
) -> str:

    text = re.sub(
        r"\s+",
        " ",
        text
    )

    return text.strip()


# ============================================================
# CREATE CHUNKS
# ============================================================

def create_chunks(
    text: str,
    chunk_size: int = 1000,
    overlap: int = 200
):

    chunks = []


    if not text:

        return chunks


    start = 0


    while start < len(text):

        end = (
            start
            + chunk_size
        )


        chunk = (
            text[start:end]
            .strip()
        )


        if chunk:

            chunks.append(
                chunk
            )


        if end >= len(text):

            break


        start += (
            chunk_size
            - overlap
        )


    return chunks


# ============================================================
# RETRIEVE USER'S RELEVANT CHUNKS
# ============================================================

def retrieve_chunks(
    question: str,
    user_id: int,
    top_k: int = 3,
    subject_id=None,
    document_id=None
):

    question = question.strip()


    if not question:

        raise HTTPException(
            status_code=400,
            detail="Question cannot be empty."
        )


    top_k = max(
        1,
        min(
            top_k,
            10
        )
    )


    # --------------------------------------------------------
    # Check this user has documents
    # --------------------------------------------------------

    documents = get_documents(
        user_id
    )


    if not documents:

        raise HTTPException(
            status_code=400,
            detail=(
                "You have not uploaded any PDFs yet. "
                "Please upload at least one PDF first."
            )
        )


    # --------------------------------------------------------
    # Question embedding
    # --------------------------------------------------------

    question_embedding = embed_text(
        question
    )


    # --------------------------------------------------------
    # Search only user's vectors
    # --------------------------------------------------------

    results = search_chunks(
        query_embedding=
            question_embedding,

        user_id=
            user_id,

        top_k=
            top_k,

        subject_id=
            subject_id,

        document_id=
            document_id
    )


    return results


# ============================================================
# EXTRACT TEXT FROM A PDF
# ============================================================

# MuPDF must not run in two threads at once, and uploads now do
_pymupdf_lock = threading.Lock()


def extract_pdf_chunks(
    pdf_bytes: bytes,
    filename: str
) -> tuple[int, list[dict]]:
    """
    Return (page count, text chunks) for an uploaded PDF. Raises a 400
    if it can't be read, has too many pages or contains no text.
    """

    with _pymupdf_lock:

        try:
            document = pymupdf.open(
                stream=pdf_bytes,
                filetype="pdf"
            )

        except Exception:
            logger.warning("Rejected an unreadable PDF", exc_info=True)

            raise HTTPException(
                status_code=400,
                detail=(
                    "This file could not be read as a PDF. "
                    "It may be damaged."
                )
            )

        with document:

            if document.needs_pass:

                raise HTTPException(
                    status_code=400,
                    detail=(
                        "This PDF is password-protected. Remove the "
                        "password and upload it again."
                    )
                )

            total_pages = len(document)

            if total_pages == 0:

                raise HTTPException(
                    status_code=400,
                    detail="PDF does not contain any pages."
                )

            if total_pages > MAX_PDF_PAGES:

                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"This PDF has {total_pages} pages. The maximum "
                        f"is {MAX_PDF_PAGES}, so split it into parts."
                    )
                )

            page_texts = [
                clean_text(page.get_text("text"))
                for page in document
            ]

    chunks = [
        {
            "filename": filename,
            "page": page_number,
            "chunk": chunk_number,
            "text": chunk
        }
        for page_number, page_text in enumerate(page_texts, start=1)
        for chunk_number, chunk in enumerate(create_chunks(page_text), start=1)
    ]

    if not chunks:

        raise HTTPException(
            status_code=400,
            detail=(
                "No readable text was found "
                "in this PDF. The PDF may "
                "contain scanned images."
            )
        )

    return total_pages, chunks


# ============================================================
# UPLOAD PDF TO SUBJECT - PROTECTED
# ============================================================

@app.post("/upload-pdf")
def upload_pdf(
    subject_id: int | None = None,
    file: UploadFile = File(...),

    user_id: int = Depends(
        get_current_user_id
    ),
    user_timezone: tzinfo = Depends(get_timezone)
):

    # --------------------------------------------------------
    # Verify subject belongs to logged-in user (subject is
    # optional - a document can be uploaded without one)
    # --------------------------------------------------------

    subject = None

    if subject_id is not None:

        subject = get_subject(
            subject_id=subject_id,
            user_id=user_id
        )

        if not subject:

            raise HTTPException(
                status_code=404,
                detail=(
                    "Subject not found or "
                    "does not belong to you."
                )
            )


    # --------------------------------------------------------
    # Validate filename
    # --------------------------------------------------------

    if not file.filename:

        raise HTTPException(
            status_code=400,
            detail="PDF filename is missing."
        )


    # --------------------------------------------------------
    # Validate PDF type
    # --------------------------------------------------------

    if (
        file.content_type != "application/pdf"
        and not file.filename.lower().endswith(".pdf")
    ):

        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed."
        )


    if len(file.filename) > MAX_FILENAME_LENGTH:

        raise HTTPException(
            status_code=400,
            detail=(
                "The file name is too long (maximum "
                f"{MAX_FILENAME_LENGTH} characters)."
            )
        )


    # --------------------------------------------------------
    # Check size before reading the file into memory
    # --------------------------------------------------------

    if file.size is not None and file.size > MAX_UPLOAD_BYTES:

        raise HTTPException(
            status_code=413,
            detail=UPLOAD_TOO_LARGE
        )


    try:

        # ----------------------------------------------------
        # Read PDF
        # ----------------------------------------------------

        pdf_bytes = file.file.read(MAX_UPLOAD_BYTES + 1)


        if not pdf_bytes:

            raise HTTPException(
                status_code=400,
                detail="Uploaded PDF is empty."
            )


        if len(pdf_bytes) > MAX_UPLOAD_BYTES:

            raise HTTPException(
                status_code=413,
                detail=UPLOAD_TOO_LARGE
            )


        total_pages, new_chunks = extract_pdf_chunks(
            pdf_bytes,
            file.filename
        )


        # ----------------------------------------------------
        # Create embeddings
        # ----------------------------------------------------

        texts = [
            chunk["text"]
            for chunk in new_chunks
        ]


        embeddings = embed_texts(
            texts
        )


        # ----------------------------------------------------
        # Validate embedding dimensions
        # ----------------------------------------------------

        if (
            len(embeddings.shape) != 2
            or embeddings.shape[1] != EMBEDDING_DIMENSIONS
        ):

            raise RuntimeError(
                "Unexpected embedding dimensions. "
                f"Expected {EMBEDDING_DIMENSIONS}, received {embeddings.shape}."
            )


        # ----------------------------------------------------
        # Save document under logged-in user's subject
        # ----------------------------------------------------

        document_id = save_document(
            filename=file.filename,
            total_pages=total_pages,
            chunks=new_chunks,
            embeddings=embeddings,
            user_id=user_id,
            subject_id=subject_id
        )


        # ----------------------------------------------------
        # Keep the original PDF for citation previews. Not
        # fatal: without it, previews fall back to the
        # extracted page text.
        # ----------------------------------------------------

        log_activity(user_id, "pdf_upload", user_timezone)

        file_stored = False

        try:
            relative_path = storage.save_document_file(
                user_id=user_id,
                document_id=document_id,
                pdf_bytes=pdf_bytes
            )

            set_document_file_path(
                document_id=document_id,
                user_id=user_id,
                file_path=relative_path
            )

            file_stored = True

        except Exception:
            storage.delete_document_file(user_id, document_id)

            logger.exception(
                "Could not store the PDF for document %s", document_id
            )


        # ----------------------------------------------------
        # Current user's totals
        # ----------------------------------------------------

        documents = get_documents(
            user_id
        )


        total_stored_chunks = sum(
            item["total_chunks"]
            for item in documents
        )


        return {
            "message":
                "PDF uploaded successfully",

            "document_id":
                document_id,

            "filename":
                file.filename,

            "subject": (
                {
                    "id": subject["id"],
                    "name": subject["name"]
                }
                if subject
                else None
            ),

            "total_pages":
                total_pages,

            "chunks_created":
                len(new_chunks),

            "your_total_stored_chunks":
                total_stored_chunks,

            "your_stored_documents":
                len(documents),

            "embedding_dimensions":
                int(embeddings.shape[1]),

            "storage":
                "PostgreSQL + pgvector",

            "original_file_stored":
                file_stored,

            "private_to_user":
                True
        }


    except HTTPException:

        raise


    except ConflictError as e:

        raise HTTPException(
            status_code=409,
            detail=str(e)
        )


    except Exception:

        logger.exception("Could not process PDF")

        raise HTTPException(
            status_code=500,
            detail="Could not process PDF. Please try again."
        )


    finally:

        file.file.close()

# ============================================================
# SEMANTIC SEARCH BY SUBJECT - PROTECTED
# ============================================================

@app.post("/search")
def semantic_search(
    request: SearchRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        # ----------------------------------------------------
        # Verify subject belongs to current user
        # ----------------------------------------------------

        subject = get_subject(
            subject_id=request.subject_id,
            user_id=user_id
        )

        if not subject:

            raise HTTPException(
                status_code=404,
                detail=(
                    "Subject not found or "
                    "does not belong to you."
                )
            )

        # ----------------------------------------------------
        # Search only this subject
        # ----------------------------------------------------

        results = retrieve_chunks(
            question=request.question,
            user_id=user_id,
            top_k=request.top_k,
            subject_id=request.subject_id
        )

        return {
            "question": request.question,

            "subject": {
                "id": subject["id"],
                "name": subject["name"]
            },

            "results_found": len(results),

            "results": results,

            "search_engine": "PostgreSQL + pgvector",

            "subject_filtered": True,

            "private_to_user": True
        }

    except HTTPException:

        raise

    except Exception:

        logger.exception("Semantic search failed")

        raise HTTPException(
            status_code=500,
            detail="Semantic search failed. Please try again."
        )


# ============================================================
# CALL OPENROUTER CHAT COMPLETION
# ============================================================

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

# Worth retrying on the fallback model: rate limited (429), model
# overloaded or unreachable upstream (502/503), or the model no
# longer offered on the free tier (404 "no endpoints found").
OPENROUTER_FALLBACK_STATUSES = {404, 429, 502, 503}


class OpenRouterError(Exception):

    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def llm_http_error(status_code: int) -> HTTPException:
    """
    What the student sees when the AI service fails. Its own 4xx codes
    are never passed on: a 401 for our API key, say, would look like
    the student's session had expired.
    """

    if status_code == 429:
        return HTTPException(
            status_code=429,
            detail="The AI is busy right now. Please try again in a minute."
        )

    return HTTPException(
        status_code=503 if status_code == 503 else 502,
        detail="The AI service is unavailable right now. Please try again later."
    )


def raise_for_error_body(data: dict) -> None:
    """
    Upstream provider failures can arrive as HTTP 200 + an error body,
    or as an error inside a stream. Raise those as OpenRouterError.
    """

    if data.get("error"):
        error = data["error"] if isinstance(data["error"], dict) else {}

        try:
            code = int(error.get("code") or 502)
        except (TypeError, ValueError):
            code = 502

        if not 400 <= code <= 599:
            code = 502

        raise OpenRouterError(
            code,
            str(error.get("message") or data["error"])
        )


def llm_models() -> list[str]:
    """
    The models to try, in order.
    """

    models = [OPENROUTER_MODEL]

    if OPENROUTER_FALLBACK_MODEL and OPENROUTER_FALLBACK_MODEL != OPENROUTER_MODEL:
        models.append(OPENROUTER_FALLBACK_MODEL)

    return models


async def request_completion(
    client: httpx.AsyncClient,
    model: str,
    messages: list[dict]
) -> tuple[str, str]:
    """
    One chat completion against one model. Raises OpenRouterError
    for anything that isn't a usable, non-empty answer.
    """

    response = await client.post(
        OPENROUTER_URL,
        headers={
            "Authorization": f"Bearer {OPENROUTER_API_KEY}",
            "Content-Type": "application/json"
        },
        json={
            "model": model,
            "messages": messages
        }
    )

    if response.status_code != 200:
        raise OpenRouterError(response.status_code, response.text)

    try:
        data = response.json()
    except ValueError:
        raise OpenRouterError(502, "OpenRouter returned invalid JSON.")

    raise_for_error_body(data)

    choices = data.get("choices") or []
    content = (
        (choices[0].get("message") or {}).get("content")
        if choices
        else None
    )

    if not content or not content.strip():
        raise OpenRouterError(502, "OpenRouter returned an empty answer.")

    return content, data.get("model") or model


async def call_openrouter(
    messages: list[dict],
    timeout: float = OPENROUTER_TIMEOUT_SECONDS
) -> tuple[str, str]:
    """
    Send a chat completion to the configured free model and return
    (answer_text, model_used). If it is rate-limited, unavailable or
    times out, retry once on the fallback model. Shared by /ask,
    /summarize, /quizzes, /exam and /flashcards.
    """

    if not OPENROUTER_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="AI features are not set up on this server yet."
        )

    models = llm_models()

    async with httpx.AsyncClient(timeout=timeout) as client:

        for index, model in enumerate(models):

            has_fallback = index < len(models) - 1

            try:
                return await request_completion(client, model, messages)

            except OpenRouterError as e:
                if not has_fallback or e.status_code not in OPENROUTER_FALLBACK_STATUSES:
                    logger.error(
                        "OpenRouter model %s failed (%s): %s",
                        model, e.status_code, e.detail[:1000]
                    )

                    raise llm_http_error(e.status_code)

                logger.warning(
                    "OpenRouter model %s failed (%s); retrying with %s",
                    model, e.status_code, models[index + 1]
                )

            except httpx.TimeoutException:
                if not has_fallback:
                    raise HTTPException(
                        status_code=504,
                        detail="The AI took too long to answer. Please try again."
                    )

                logger.warning(
                    "OpenRouter model %s timed out; retrying with %s",
                    model, models[index + 1]
                )

            except httpx.RequestError:
                # A network problem would hit the fallback too
                logger.exception("Could not connect to OpenRouter")

                raise HTTPException(
                    status_code=502,
                    detail="Could not reach the AI service. Please try again."
                )


# ============================================================
# CONVERSATION MEMORY
# ============================================================

# "[1]" or "[1, 2]" in an answer, but not the index in "list[0]"
SOURCE_NUMBERS = re.compile(r"(?<!\w)\[\d{1,2}(?:\s*,\s*\d{1,2})*\]")


def recent_history(
    history: list[ChatMessage]
) -> list[dict]:
    """
    The last few messages, each kept to a sensible length, starting
    with one of the student's questions. Source numbers are taken out
    of earlier answers, as [1] is another page in the next one.
    """

    messages = [
        {
            "role": message.role,
            "content": (
                SOURCE_NUMBERS.sub("", message.content)
                if message.role == "assistant"
                else message.content
            )[:MAX_HISTORY_MESSAGE_CHARS]
        }
        for message in history[-MAX_HISTORY_MESSAGES:]
    ]

    while messages and messages[0]["role"] != "user":
        messages.pop(0)

    return messages


def retrieve_for_conversation(
    question: str,
    history: list[dict],
    **scope
):
    """
    Find the passages for a question that may be a follow-up.

    "Explain that more simply" matches nothing useful by itself, so
    earlier questions are put in front of it, newest first, until the
    search finds something related. That keeps it on the latest topic,
    and a question that is clear by itself is searched for alone.
    """

    earlier = [
        message["content"]
        for message in history
        if message["role"] == "user"
    ]

    best = []
    best_score = 0.0

    for start in range(len(earlier), -1, -1):
        results = retrieve_chunks(
            question="\n".join([*earlier[start:], question]),
            **scope
        )

        # No PDFs in this scope, whatever the question
        if not results:
            return results

        score = results[0]["similarity_score"]

        if not best or score > best_score:
            best, best_score = results, score

        if score >= RELATED_SIMILARITY:
            break

    return best


# ============================================================
# PREPARE A TUTOR ANSWER
# ============================================================

# The app typesets what is between dollar signs
MATH_RULE = (
    "Write mathematics as LaTeX between dollar signs, like "
    "$E = mc^2$, or between $$ for a formula on its own line."
)

# The same inside JSON, where a backslash has to be doubled
JSON_MATH_RULE = (
    "Write mathematics as LaTeX between dollar signs, like "
    "$E = mc^2$. This is JSON, so double every backslash in it: "
    "\\\\frac, not \\frac."
)


async def prepare_answer(
    request: AskRequest,
    user_id: int
) -> dict:
    """
    Everything /ask and /ask/stream do before the AI writes: check the
    scope, find the passages, and build the prompt and citations.
    """

    if not OPENROUTER_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="AI features are not set up on this server yet."
        )

    # --------------------------------------------------------
    # Resolve scope: one document > one subject > everything
    # the user owns. Each is independently ownership-checked.
    # --------------------------------------------------------

    subject = None
    document = None

    if request.document_id is not None:

        document = await run_in_threadpool(
            get_document,
            document_id=request.document_id,
            user_id=user_id
        )

        if not document:
            raise HTTPException(
                status_code=404,
                detail="Document not found or does not belong to you."
            )

        scope_label = document["filename"]
        scope_description = f"the document \"{document['filename']}\""

    elif request.subject_id is not None:

        subject = await run_in_threadpool(
            get_subject,
            subject_id=request.subject_id,
            user_id=user_id
        )

        if not subject:
            raise HTTPException(
                status_code=404,
                detail="Subject not found or does not belong to you."
            )

        scope_label = subject["name"]
        scope_description = f"the subject \"{subject['name']}\""

    else:
        scope_label = "All Materials"
        scope_description = "all of the student's uploaded materials"

    history = recent_history(request.history)

    relevant_chunks = await run_in_threadpool(
        retrieve_for_conversation,
        question=request.question,
        history=history,
        user_id=user_id,
        top_k=request.top_k,
        subject_id=request.subject_id if document is None else None,
        document_id=request.document_id
    )

    if not relevant_chunks:
        raise HTTPException(
            status_code=404,
            detail=f"No relevant study material was found in {scope_description}."
        )

    # One citation per document page, carrying the passage the
    # answer was grounded in so the viewer can show it. The AI cites
    # them by their place in this list, starting from 1.
    sources = []
    source_numbers = {}
    context_parts = []

    for item in relevant_chunks:
        source_key = (item["document_id"], item["page"])

        if source_key not in source_numbers:
            sources.append(
                {
                    "document_id": item["document_id"],
                    "filename": item["filename"],
                    "page": item["page"],
                    "snippet": item["text"]
                }
            )
            source_numbers[source_key] = len(sources)

        context_parts.append(
            f"""
SOURCE [{source_numbers[source_key]}]
File: {item['filename']}
Page: {item['page']}
Similarity: {item['similarity_score']}

CONTENT
{item['text']}
"""
        )

    context = "\n\n".join(context_parts)

    system_prompt = f"""
You are StudyPilot AI, an educational study assistant.

Your job is to help students understand their uploaded
lecture material from {scope_description}.

IMPORTANT RULES:

1. Answer using ONLY the lecture context provided.
2. Do not invent information.
3. If the context does not contain enough information, say:
   "The uploaded lecture material does not provide enough
   information to answer this question."
4. Explain the answer clearly and in a student-friendly way.
5. Keep the answer focused on the student's question.
6. Do not invent filenames or page numbers.
7. Do not claim information came from a source unless it
   appears in the supplied context.
8. When useful, organize explanations using short sections
   or bullet points.
9. Do not use information outside of {scope_description}.
10. End each statement taken from the context with the number of
    its source in square brackets, like [1] or [1][2]. Use only
    the numbers given, and do not list the sources at the end.
11. {MATH_RULE}
"""

    if history:
        system_prompt += """12. Earlier messages show what a follow-up such as "explain
    that more simply" or "give me an example" refers to. Facts
    must still come from the lecture context.
"""

    user_prompt = f"""
SELECTED SCOPE:

{scope_label}


LECTURE CONTEXT:

{context}


STUDENT QUESTION:

{request.question}


Answer the student's question using only the lecture context
from the selected scope.
"""

    return {
        "messages": [
            {
                "role": "system",
                "content": system_prompt
            },
            *history,
            {
                "role": "user",
                "content": user_prompt
            }
        ],
        "sources": sources,
        "scope": scope_label,
        "subject": (
            {"id": subject["id"], "name": subject["name"]}
            if subject
            else None
        ),
        "document": (
            {"id": document["id"], "filename": document["filename"]}
            if document
            else None
        )
    }


# ============================================================
# ASK AI BY SUBJECT - PROTECTED
# ============================================================

@app.post("/ask")
async def ask_ai(
    request: AskRequest,
    user_id: int = Depends(
        get_current_user_id
    ),
    user_timezone: tzinfo = Depends(get_timezone)
):

    prepared = await prepare_answer(request, user_id)

    try:
        answer, model_used = await call_openrouter(prepared["messages"])

    except HTTPException:
        raise

    except Exception:

        logger.exception("Could not generate AI answer")

        raise HTTPException(
            status_code=500,
            detail="Could not generate AI answer. Please try again."
        )

    await run_in_threadpool(
        log_activity, user_id, "ai_question", user_timezone
    )

    return {
        "question": request.question,
        "scope": prepared["scope"],
        "subject": prepared["subject"],
        "document": prepared["document"],
        "answer": answer,
        "model_used": model_used,
        "sources": prepared["sources"],
        "subject_filtered": True,
        "private_to_user": True
    }


# ============================================================
# STREAM A CHAT COMPLETION
# ============================================================

async def stream_completion(
    client: httpx.AsyncClient,
    model: str,
    messages: list[dict]
):
    """
    One streamed completion against one model, yielding (text, model)
    as it is written. Raises OpenRouterError if the model refuses,
    writes nothing, or stops before it has finished.
    """

    wrote_text = False
    finished = False

    async with client.stream(
        "POST",
        OPENROUTER_URL,
        headers={
            "Authorization": f"Bearer {OPENROUTER_API_KEY}",
            "Content-Type": "application/json"
        },
        json={
            "model": model,
            "messages": messages,
            "stream": True
        }
    ) as response:

        if response.status_code != 200:
            body = await response.aread()

            raise OpenRouterError(
                response.status_code,
                body.decode("utf-8", errors="replace")
            )

        async for line in response.aiter_lines():

            # Blank separators and ": OPENROUTER PROCESSING" keep-alives
            if not line.startswith("data:"):
                continue

            payload = line[len("data:"):].strip()

            if payload == "[DONE]":
                finished = True
                break

            try:
                data = json.loads(payload)
            except ValueError:
                raise OpenRouterError(502, "OpenRouter sent an invalid chunk.")

            raise_for_error_body(data)

            choice = (data.get("choices") or [{}])[0]
            text = (choice.get("delta") or {}).get("content")

            if text:
                wrote_text = True
                yield text, data.get("model") or model

            if choice.get("finish_reason"):
                finished = True

    if not wrote_text:
        raise OpenRouterError(502, "OpenRouter returned an empty answer.")

    if not finished:
        raise OpenRouterError(502, "OpenRouter closed the stream early.")


async def stream_openrouter(
    messages: list[dict],
    timeout: float = OPENROUTER_TIMEOUT_SECONDS
):
    """
    Streaming version of call_openrouter, yielding (text, model). The
    fallback model can only step in before the first words are sent:
    after that, a failure ends the answer with an HTTPException.
    """

    cut_off = HTTPException(
        status_code=502,
        detail="The answer was cut off. Please ask again."
    )

    models = llm_models()

    async with httpx.AsyncClient(timeout=timeout) as client:

        for index, model in enumerate(models):

            has_fallback = index < len(models) - 1
            started = False

            async with aclosing(
                stream_completion(client, model, messages)
            ) as stream:

                try:
                    # Keep-alives reset the read timeout, so the wait
                    # for the first words needs a limit of its own
                    async with asyncio.timeout(timeout):
                        piece = await anext(stream)

                    started = True
                    yield piece

                    async for piece in stream:
                        yield piece

                    return

                except OpenRouterError as e:
                    logger.warning(
                        "OpenRouter stream from %s failed (%s): %s",
                        model, e.status_code, e.detail[:1000]
                    )

                    if started:
                        raise cut_off

                    if not has_fallback or e.status_code not in OPENROUTER_FALLBACK_STATUSES:
                        raise llm_http_error(e.status_code)

                except (TimeoutError, httpx.TimeoutException):
                    logger.warning("OpenRouter stream from %s timed out", model)

                    if started:
                        raise cut_off

                    if not has_fallback:
                        raise HTTPException(
                            status_code=504,
                            detail="The AI took too long to answer. Please try again."
                        )

                except httpx.RequestError:
                    logger.exception("Could not stream from OpenRouter")

                    if started:
                        raise cut_off

                    # A network problem would hit the fallback too
                    raise HTTPException(
                        status_code=502,
                        detail="Could not reach the AI service. Please try again."
                    )


# ============================================================
# ASK AI, STREAMED (SERVER-SENT EVENTS) - PROTECTED
# ============================================================

def server_sent_event(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


@app.post("/ask/stream")
async def ask_ai_stream(
    request: AskRequest,
    user_id: int = Depends(
        get_current_user_id
    ),
    user_timezone: tzinfo = Depends(get_timezone)
):
    """
    Same request as /ask, answered as a stream of events:

        sources  {scope, sources}   the citations, before any text
        token    {text}             the next piece of the answer
        done     {model_used}       the answer is complete
        error    {detail}           it failed; nothing follows

    Problems found before the AI starts (unknown subject, no PDFs) are
    ordinary HTTP errors, as with /ask.
    """

    prepared = await prepare_answer(request, user_id)

    async def events():

        yield server_sent_event(
            "sources",
            {"scope": prepared["scope"], "sources": prepared["sources"]}
        )

        model_used = None

        try:
            async with aclosing(
                stream_openrouter(prepared["messages"])
            ) as pieces:

                async for text, model in pieces:

                    if model_used is None:
                        await run_in_threadpool(
                            log_activity, user_id, "ai_question", user_timezone
                        )

                    model_used = model

                    yield server_sent_event("token", {"text": text})

            yield server_sent_event("done", {"model_used": model_used})

        except HTTPException as e:
            yield server_sent_event("error", {"detail": e.detail})

        except Exception:
            logger.exception("Could not stream AI answer")

            yield server_sent_event(
                "error",
                {"detail": "Could not generate AI answer. Please try again."}
            )

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        # Proxies such as nginx would otherwise hold the text back
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    )


# ============================================================
# SUMMARY PROMPTS
# ============================================================

SUMMARY_TYPES = {
    "short": (
        "Write a SHORT summary (roughly 150-250 words) of the "
        "lecture material below. Cover only the most important "
        "concepts and definitions, using concise bullet points."
    ),
    "detailed": (
        "Write a DETAILED, well-structured summary of the "
        "lecture material below. Organize it with clear "
        "headings that follow the material's own structure. "
        "Include key definitions, explanations and examples. "
        "Do not skip topics covered in the material."
    ),
}

SUMMARY_SYSTEM_PROMPT = """
You are StudyPilot AI, an educational study assistant that
writes lecture summaries for students.

IMPORTANT RULES:

1. Summarize using ONLY the lecture material provided.
2. Do not invent facts, definitions or examples that are not
   present in the material.
3. Write in clear, student-friendly language.
4. Use Markdown formatting (headings, bullet points) where it
   improves readability.
""" + f"5. {MATH_RULE}\n"

BATCH_SUMMARY_SYSTEM_PROMPT = """
You are StudyPilot AI. Summarize the excerpt below concisely
and factually, preserving key terms, definitions and facts.

This excerpt is only PART of a larger document. Do not add an
introduction or conclusion, and do not say things like
"this excerpt discusses" - just state the content directly.
"""


# ============================================================
# BATCH CHUNKS FOR SUMMARIZATION
# ============================================================

def batch_chunks_by_char_limit(
    chunks,
    max_chars: int
):
    """
    Group ordered chunk rows into text batches, each kept under
    max_chars, without splitting a chunk across batches.
    """

    batches = []
    current_parts = []
    current_length = 0

    for row in chunks:

        piece = f"[{row['filename']} - page {row['page']}]\n{row['text']}"

        if (
            current_parts
            and current_length + len(piece) > max_chars
        ):
            batches.append("\n\n".join(current_parts))
            current_parts = []
            current_length = 0

        current_parts.append(piece)
        current_length += len(piece)

    if current_parts:
        batches.append("\n\n".join(current_parts))

    return batches


# ============================================================
# GENERATE SUMMARY (MAP-REDUCE FOR LONG MATERIAL)
# ============================================================

async def generate_summary(
    chunks,
    summary_type: str
) -> tuple[str, str]:
    """
    Summarize an ordered list of chunk rows. Small documents are
    summarized in a single call. Larger documents are summarized
    in batches first (map), then the batch summaries are combined
    into one final summary (reduce), keeping every call within a
    safe context size for the free-tier model.
    """

    instructions = SUMMARY_TYPES[summary_type]

    total_length = sum(
        len(row["text"])
        for row in chunks
    )

    if total_length <= SUMMARY_SINGLE_PASS_CHAR_LIMIT:

        material = "\n\n".join(
            f"[{row['filename']} - page {row['page']}]\n{row['text']}"
            for row in chunks
        )

        answer, model_used = await call_openrouter(
            [
                {
                    "role": "system",
                    "content": SUMMARY_SYSTEM_PROMPT
                },
                {
                    "role": "user",
                    "content": f"{instructions}\n\nLECTURE MATERIAL:\n\n{material}"
                }
            ]
        )

        return answer, model_used

    # --------------------------------------------------------
    # Map: summarize each batch independently
    # --------------------------------------------------------

    batches = batch_chunks_by_char_limit(
        chunks,
        SUMMARY_BATCH_CHAR_LIMIT
    )

    batch_summaries = []
    model_used = OPENROUTER_MODEL

    for batch_text in batches:

        batch_answer, model_used = await call_openrouter(
            [
                {
                    "role": "system",
                    "content": BATCH_SUMMARY_SYSTEM_PROMPT
                },
                {
                    "role": "user",
                    "content": batch_text
                }
            ]
        )

        batch_summaries.append(batch_answer)

    # --------------------------------------------------------
    # Reduce: combine batch summaries into the final summary
    # --------------------------------------------------------

    combined = "\n\n".join(batch_summaries)

    final_answer, model_used = await call_openrouter(
        [
            {
                "role": "system",
                "content": SUMMARY_SYSTEM_PROMPT
            },
            {
                "role": "user",
                "content": (
                    f"{instructions}\n\n"
                    "The lecture material was already condensed "
                    "into the notes below (covering the full "
                    "document in order). Write the final summary "
                    f"from these notes:\n\n{combined}"
                )
            }
        ]
    )

    return final_answer, model_used


# ============================================================
# GENERATE AI SUMMARY - PROTECTED
# ============================================================

@app.post("/summarize")
async def create_summary(
    request: SummaryRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    summary_type = request.summary_type.strip().lower()

    if summary_type not in SUMMARY_TYPES:
        raise HTTPException(
            status_code=400,
            detail="summary_type must be 'short' or 'detailed'."
        )

    subject = await run_in_threadpool(
        get_subject,
        subject_id=request.subject_id,
        user_id=user_id
    )

    if not subject:
        raise HTTPException(
            status_code=404,
            detail="Subject not found or does not belong to you."
        )

    if request.document_id is not None:

        document = await run_in_threadpool(
            get_document,
            document_id=request.document_id,
            user_id=user_id
        )

        if (
            not document
            or document["subject_id"] != subject["id"]
        ):
            raise HTTPException(
                status_code=404,
                detail="Document not found in this subject."
            )

        chunks = await run_in_threadpool(
            get_document_chunks,
            document_id=request.document_id,
            user_id=user_id
        )

        source_label = document["filename"]

    else:

        chunks = await run_in_threadpool(
            get_subject_chunks,
            subject_id=request.subject_id,
            user_id=user_id
        )

        source_label = subject["name"]

    if not chunks:
        raise HTTPException(
            status_code=400,
            detail=(
                "No study material available to summarize. "
                "Upload a PDF first."
            )
        )

    content, model_used = await generate_summary(
        chunks,
        summary_type
    )

    summary = await run_in_threadpool(
        save_summary,
        user_id=user_id,
        subject_id=request.subject_id,
        document_id=request.document_id,
        summary_type=summary_type,
        content=content,
        model_used=model_used
    )

    return {
        "message": "Summary generated successfully",
        "summary": summary,
        "source": source_label,
        "chunks_used": len(chunks)
    }


# ============================================================
# LIST MY SUMMARIES - PROTECTED
# ============================================================

@app.get("/summaries")
def list_summaries(
    subject_id: int | None = None,
    document_id: int | None = None,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        summaries = get_summaries(
            user_id=user_id,
            subject_id=subject_id,
            document_id=document_id
        )

        return {
            "total_summaries": len(summaries),
            "summaries": summaries
        }

    except Exception:

        logger.exception("Could not retrieve summaries")

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve summaries. Please try again."
        )


# ============================================================
# GET ONE SUMMARY - PROTECTED
# ============================================================

@app.get("/summaries/{summary_id}")
def view_summary(
    summary_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
):

    summary = get_summary(
        summary_id=summary_id,
        user_id=user_id
    )

    if not summary:
        raise HTTPException(
            status_code=404,
            detail="Summary not found."
        )

    return {"summary": summary}


# ============================================================
# DELETE SUMMARY - PROTECTED
# ============================================================

@app.delete("/summaries/{summary_id}")
def remove_summary(
    summary_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        deleted = delete_summary(
            summary_id=summary_id,
            user_id=user_id
        )

        if not deleted:
            raise HTTPException(
                status_code=404,
                detail="Summary not found."
            )

        return {
            "message": "Summary deleted successfully",
            "summary_id": summary_id
        }

    except HTTPException:
        raise

    except Exception:

        logger.exception("Could not delete summary")

        raise HTTPException(
            status_code=500,
            detail="Could not delete summary. Please try again."
        )


# ============================================================
# QUIZ GENERATION LIMITS
# ============================================================

QUIZ_MAX_QUESTIONS_PER_TYPE = 10
QUIZ_MAX_TOTAL_QUESTIONS = 15


# ============================================================
# QUIZ PROMPT
# ============================================================

QUIZ_SYSTEM_PROMPT = """
You are StudyPilot AI, generating exam-style practice questions
from a student's lecture material.

IMPORTANT RULES:

1. Base every question strictly on the material provided. Do not
   invent facts, numbers or terms that are not present in it.
2. Respond with ONLY a valid JSON array - no markdown formatting,
   no code fences, no commentary before or after the JSON.
3. Every element of the array must be an object in ONE of these
   two exact shapes:

   Multiple-choice:
   {"type": "mcq", "topic": "short 2-4 word topic label", "question": "...", "options": ["...", "...", "...", "..."], "correct_answer": "...", "explanation": "..."}

   Written / short answer:
   {"type": "written", "topic": "short 2-4 word topic label", "question": "...", "correct_answer": "a concise model answer", "explanation": "..."}

4. For "mcq" questions, "options" must contain between 3 and 5
   distinct answer choices, and "correct_answer" must be an exact
   copy of one of the strings in "options".
5. "explanation" should briefly justify the correct answer using
   the material.
6. "topic" should name the specific concept the question tests
   (e.g. "Sensor Accuracy", "TCP Handshake"), reused consistently
   when multiple questions cover the same concept.
""" + f"7. {JSON_MATH_RULE}\n"


# ============================================================
# PARSE AI-GENERATED QUIZ JSON
# ============================================================

def unwrap_json_list(data):
    """
    Some models wrap the requested JSON array in an object, e.g.
    {"questions": [...]} or {"flashcards": [...]}; return the array.
    """

    if isinstance(data, dict):
        for value in data.values():
            if isinstance(value, list):
                return value

    return data


# LaTeX commands that start like a JSON escape: "\times" would be
# read as a tab and "imes", and "\frac" as a form feed and "rac"
_LATEX_LIKE_ESCAPES = re.compile(
    r"(?:bar|begin|beta|big|binom|bmod|boldsymbol|bot|bullet"
    r"|flat|forall|frac"
    r"|nabla|ne|neg|neq|nmid|not|notin|nu"
    r"|rangle|rceil|rfloor|rho|right|rightarrow"
    r"|tan|tanh|tau|text|textbf|tfrac|therefore|theta|tilde|times|to|top|triangle"
    r")(?![a-zA-Z])"
)


def repair_latex_escapes(text: str) -> str:
    """
    Double the backslashes of LaTeX commands that a model forgot to
    escape in its JSON. Real JSON escapes are left as they are.
    """

    def repair(match):
        following = match.string[match.start() + 1:match.start() + 20]

        if following[:1] in ('"', "\\", "/"):
            return match.group()

        if following[:1] == "u":
            valid = re.match(r"u[0-9a-fA-F]{4}", following)
        else:
            valid = (
                following[:1] in tuple("bfnrt")
                and not _LATEX_LIKE_ESCAPES.match(following)
            )

        return match.group() if valid else "\\" + match.group()

    # Takes the next character along, so an escaped backslash counts once
    return re.sub(r"\\[\s\S]", repair, text)


def parse_quiz_questions(raw_text: str):
    """
    Parse and validate the LLM's JSON quiz response into a clean
    list of question dicts, discarding any malformed entries.
    """

    text = raw_text.strip()

    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)

    text = repair_latex_escapes(text)

    try:
        data = json.loads(text)

    except json.JSONDecodeError:

        start = text.find("[")
        end = text.rfind("]")

        if start == -1 or end == -1 or end <= start:
            raise HTTPException(
                status_code=502,
                detail="Could not parse the AI-generated quiz. Please try again."
            )

        try:
            data = json.loads(text[start:end + 1])

        except json.JSONDecodeError:
            raise HTTPException(
                status_code=502,
                detail="Could not parse the AI-generated quiz. Please try again."
            )

    data = unwrap_json_list(data)

    if not isinstance(data, list):
        raise HTTPException(
            status_code=502,
            detail="The AI-generated quiz was not in the expected format."
        )

    questions = []

    for item in data:

        if not isinstance(item, dict):
            continue

        question_type = str(item.get("type", "")).strip().lower()
        question_text = str(item.get("question", "")).strip()
        correct_answer = str(item.get("correct_answer", "")).strip()
        explanation = str(item.get("explanation", "")).strip() or None
        topic = str(item.get("topic", "")).strip() or "General"

        if not question_text or not correct_answer:
            continue

        if question_type == "mcq":

            raw_options = item.get("options")

            if not isinstance(raw_options, list):
                continue

            options = []

            for option in raw_options:
                option_text = str(option).strip()

                if option_text and option_text not in options:
                    options.append(option_text)

            if len(options) < 2 or correct_answer not in options:
                continue

            questions.append({
                "type": "mcq",
                "topic": topic,
                "question": question_text,
                "options": options,
                "correct_answer": correct_answer,
                "explanation": explanation
            })

        elif question_type == "written":

            questions.append({
                "type": "written",
                "topic": topic,
                "question": question_text,
                "options": None,
                "correct_answer": correct_answer,
                "explanation": explanation
            })

    if not questions:
        raise HTTPException(
            status_code=502,
            detail="The AI did not return any valid quiz questions. Please try again."
        )

    return questions


# ============================================================
# GENERATE QUIZ QUESTIONS (MAP-REDUCE FOR LONG MATERIAL)
# ============================================================

async def generate_quiz_questions(
    chunks,
    num_mcq: int,
    num_written: int,
    exam_mode: bool = False,
    focus_topics: list[str] | None = None,
    practice_topic: str | None = None
) -> tuple[list, str]:
    """
    Build quiz-ready material from a document/subject's chunks
    and ask the LLM for structured questions. Large material is
    first condensed through the same map-reduce summarizer used
    for /summarize, keeping the final prompt within a safe
    context size.

    In exam_mode, the prompt asks for comprehensive, varied-
    difficulty coverage of the whole subject. If focus_topics is
    given (topics the student has previously scored low on), the
    LLM is asked to weight extra questions toward them. If
    practice_topic is given, every question targets that one
    topic instead (a targeted drill of a weak area).
    """

    total_length = sum(
        len(row["text"])
        for row in chunks
    )

    if total_length <= SUMMARY_SINGLE_PASS_CHAR_LIMIT:

        material = "\n\n".join(
            f"[{row['filename']} - page {row['page']}]\n{row['text']}"
            for row in chunks
        )

    else:

        material, _ = await generate_summary(
            chunks,
            "detailed"
        )

    exam_instructions = (
        """
This is a comprehensive practice EXAM covering the entire
subject. Include a mix of easy, medium and hard questions, and
spread questions across all the major topics in the material
rather than clustering on one section.
"""
        if exam_mode
        else ""
    )

    focus_instructions = (
        f"""
The student has previously struggled with these topics:
{", ".join(focus_topics)}.
Weight extra questions toward these topics, while still
covering the material broadly.
"""
        if focus_topics
        else ""
    )

    practice_instructions = (
        f"""
This is a targeted PRACTICE drill. The student is weak on the
topic "{practice_topic}". Every question must test this topic
(or concepts directly tied to it) using only the material above,
and every question's "topic" field must be exactly
"{practice_topic}" so their progress on it can be tracked.
"""
        if practice_topic
        else ""
    )

    user_prompt = f"""
LECTURE MATERIAL:

{material}

{exam_instructions}
{focus_instructions}
{practice_instructions}

Generate exactly {num_mcq} multiple-choice questions and
{num_written} written questions from this material, following
the required JSON format.
"""

    raw_answer, model_used = await call_openrouter(
        [
            {
                "role": "system",
                "content": QUIZ_SYSTEM_PROMPT
            },
            {
                "role": "user",
                "content": user_prompt
            }
        ]
    )

    questions = parse_quiz_questions(raw_answer)

    return questions, model_used


# ============================================================
# PUBLIC QUIZ VIEW (HIDES ANSWER KEY)
# ============================================================

def public_quiz_view(quiz):
    """
    Strip correct_answer/explanation before sending a quiz to
    the client for taking, so answers aren't visible up front.
    A timed exam's questions stay hidden until its clock starts.
    """

    expires_at = quiz["expires_at"]
    hidden = quiz["time_limit_minutes"] is not None and expires_at is None

    return {
        "id": quiz["id"],
        "user_id": quiz["user_id"],
        "subject_id": quiz["subject_id"],
        "document_id": quiz["document_id"],
        "title": quiz["title"],
        "is_exam": quiz["is_exam"],
        "created_at": quiz["created_at"],
        "time_limit_minutes": quiz["time_limit_minutes"],
        "started_at": quiz["started_at"],
        "expires_at": expires_at,
        # For the countdown, so a wrong clock on the student's
        # device doesn't matter
        "seconds_remaining": (
            max(0.0, (expires_at - datetime.now(timezone.utc)).total_seconds())
            if expires_at
            else None
        ),
        "total_questions": len(quiz["questions"]),
        "questions": [] if hidden else [
            {
                "id": question["id"],
                "order_index": question["order_index"],
                "type": question["question_type"],
                "topic": question["topic"],
                "question": question["question_text"],
                "options": question["options"]
            }
            for question in quiz["questions"]
        ]
    }


# ============================================================
# GENERATE QUIZ - PROTECTED
# ============================================================

@app.post("/quizzes")
async def create_quiz_endpoint(
    request: QuizRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    num_mcq = max(0, min(request.num_mcq, QUIZ_MAX_QUESTIONS_PER_TYPE))
    num_written = max(0, min(request.num_written, QUIZ_MAX_QUESTIONS_PER_TYPE))

    if num_mcq + num_written < 1:
        raise HTTPException(
            status_code=400,
            detail="Request at least one question."
        )

    if num_mcq + num_written > QUIZ_MAX_TOTAL_QUESTIONS:
        raise HTTPException(
            status_code=400,
            detail=(
                "You can generate at most "
                f"{QUIZ_MAX_TOTAL_QUESTIONS} questions at once."
            )
        )

    subject = await run_in_threadpool(
        get_subject,
        subject_id=request.subject_id,
        user_id=user_id
    )

    if not subject:
        raise HTTPException(
            status_code=404,
            detail="Subject not found or does not belong to you."
        )

    if request.document_id is not None:

        document = await run_in_threadpool(
            get_document,
            document_id=request.document_id,
            user_id=user_id
        )

        if (
            not document
            or document["subject_id"] != subject["id"]
        ):
            raise HTTPException(
                status_code=404,
                detail="Document not found in this subject."
            )

        chunks = await run_in_threadpool(
            get_document_chunks,
            document_id=request.document_id,
            user_id=user_id
        )

        source_label = document["filename"]

    else:

        chunks = await run_in_threadpool(
            get_subject_chunks,
            subject_id=request.subject_id,
            user_id=user_id
        )

        source_label = subject["name"]

    if not chunks:
        raise HTTPException(
            status_code=400,
            detail=(
                "No study material available to generate a "
                "quiz. Upload a PDF first."
            )
        )

    focus_topic = (request.focus_topic or "").strip()[:200] or None

    questions, model_used = await generate_quiz_questions(
        chunks,
        num_mcq,
        num_written,
        practice_topic=focus_topic
    )

    title = (
        (request.title or "").strip()
        or (
            f"Practice - {focus_topic}"
            if focus_topic
            else f"Quiz - {source_label}"
        )
    )

    quiz = await run_in_threadpool(
        create_quiz,
        user_id=user_id,
        subject_id=request.subject_id,
        document_id=request.document_id,
        title=title,
        model_used=model_used,
        questions=questions
    )

    return {
        "message": "Quiz generated successfully",
        "quiz": public_quiz_view(quiz),
        "source": source_label
    }


# ============================================================
# LIST MY QUIZZES - PROTECTED
# ============================================================

@app.get("/quizzes")
def list_quizzes(
    subject_id: int | None = None,
    document_id: int | None = None,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        quizzes = get_quizzes(
            user_id=user_id,
            subject_id=subject_id,
            document_id=document_id
        )

        return {
            "total_quizzes": len(quizzes),
            "quizzes": quizzes
        }

    except Exception:

        logger.exception("Could not retrieve quizzes")

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve quizzes. Please try again."
        )


# ============================================================
# GET ONE QUIZ (FOR TAKING) - PROTECTED
# ============================================================

@app.get("/quizzes/{quiz_id}")
def view_quiz(
    quiz_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
):

    quiz = get_quiz(
        quiz_id=quiz_id,
        user_id=user_id
    )

    if not quiz:
        raise HTTPException(
            status_code=404,
            detail="Quiz not found."
        )

    quiz["questions"] = get_quiz_questions(quiz_id)

    return {"quiz": public_quiz_view(quiz)}


# ============================================================
# START A TIMED EXAM - PROTECTED
# ============================================================

# Time for the last answers to arrive once the clock runs out. Browsers
# only wake a hidden tab about once a minute.
EXAM_GRACE = timedelta(minutes=2)


@app.post("/quizzes/{quiz_id}/start")
def start_timed_exam(
    quiz_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
):
    """
    Start the clock, or return the exam that is already running.
    """

    quiz = get_quiz(
        quiz_id=quiz_id,
        user_id=user_id
    )

    if not quiz:
        raise HTTPException(
            status_code=404,
            detail="Quiz not found."
        )

    if quiz["time_limit_minutes"] is None:
        raise HTTPException(
            status_code=400,
            detail="This quiz has no time limit."
        )

    try:

        quiz = start_quiz(
            quiz_id=quiz_id,
            user_id=user_id,
            now=datetime.now(timezone.utc)
        )

        quiz["questions"] = get_quiz_questions(quiz_id)

        user = get_user_by_id(user_id)

        return {
            "quiz": public_quiz_view(quiz),
            # A new session that outlasts the exam, so nobody is
            # signed out just before handing in
            "access_token": create_access_token(
                user_id=user_id,
                email=user["email"],
                minutes=max(
                    ACCESS_TOKEN_EXPIRE_MINUTES,
                    quiz["time_limit_minutes"] + 10
                )
            )
        }

    except Exception:

        logger.exception("Could not start exam")

        raise HTTPException(
            status_code=500,
            detail="Could not start the exam. Please try again."
        )


# ============================================================
# DELETE QUIZ - PROTECTED
# ============================================================

@app.delete("/quizzes/{quiz_id}")
def remove_quiz(
    quiz_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        deleted = delete_quiz(
            quiz_id=quiz_id,
            user_id=user_id
        )

        if not deleted:
            raise HTTPException(
                status_code=404,
                detail="Quiz not found."
            )

        return {
            "message": "Quiz deleted successfully",
            "quiz_id": quiz_id
        }

    except HTTPException:
        raise

    except Exception:

        logger.exception("Could not delete quiz")

        raise HTTPException(
            status_code=500,
            detail="Could not delete quiz. Please try again."
        )


# ============================================================
# SUBMIT + GRADE QUIZ ATTEMPT - PROTECTED
# ============================================================

@app.post("/quizzes/{quiz_id}/attempts")
def submit_quiz_attempt(
    quiz_id: int,
    request: QuizAttemptRequest,
    user_id: int = Depends(
        get_current_user_id
    ),
    user_timezone: tzinfo = Depends(get_timezone)
):

    quiz = get_quiz(
        quiz_id=quiz_id,
        user_id=user_id
    )

    if not quiz:
        raise HTTPException(
            status_code=404,
            detail="Quiz not found."
        )

    questions = get_quiz_questions(quiz_id)

    if not questions:
        raise HTTPException(
            status_code=400,
            detail="This quiz has no questions."
        )

    submitted_answers = {
        item.question_id: item.answer
        for item in request.answers
    }

    graded_questions = 0
    correct_count = 0

    answer_rows = []
    breakdown = []

    for question in questions:

        user_answer = (
            submitted_answers.get(question["id"], "")
            or ""
        ).strip()

        is_correct = None

        if question["question_type"] == "mcq":

            graded_questions += 1

            is_correct = (
                user_answer.lower()
                == question["correct_answer"].strip().lower()
            )

            if is_correct:
                correct_count += 1

        answer_rows.append({
            "question_id": question["id"],
            "user_answer": user_answer,
            "is_correct": is_correct
        })

        breakdown.append({
            "question_id": question["id"],
            "type": question["question_type"],
            "topic": question["topic"],
            "question": question["question_text"],
            "options": question["options"],
            "your_answer": user_answer,
            "correct_answer": question["correct_answer"],
            "explanation": question["explanation"],
            "is_correct": is_correct
        })

    score_percent = (
        round(correct_count / graded_questions * 100, 2)
        if graded_questions > 0
        else None
    )

    try:

        attempt = save_quiz_attempt(
            quiz_id=quiz_id,
            user_id=user_id,
            total_questions=len(questions),
            graded_questions=graded_questions,
            correct_count=correct_count,
            score_percent=score_percent,
            answer_rows=answer_rows,
            late_after=(
                datetime.now(timezone.utc) - EXAM_GRACE
                if quiz["time_limit_minutes"] is not None
                else None
            )
        )

        if not attempt:
            raise HTTPException(
                status_code=409,
                detail=(
                    "This exam isn't running. If you already handed "
                    "it in, your score is on the Progress page."
                )
            )

        attempt["breakdown"] = breakdown

        log_activity(user_id, "quiz_attempt", user_timezone)

        return {
            "message": "Quiz attempt graded successfully",
            "attempt": attempt
        }

    except HTTPException:
        raise

    except Exception:

        logger.exception("Could not save quiz attempt")

        raise HTTPException(
            status_code=500,
            detail="Could not save quiz attempt. Please try again."
        )


# ============================================================
# SELF-MARK A WRITTEN ANSWER - PROTECTED
# ============================================================

@app.patch("/quizzes/{quiz_id}/attempts/{attempt_id}/answers/{question_id}")
def self_mark_answer(
    quiz_id: int,
    attempt_id: int,
    question_id: int,
    request: SelfMarkRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        attempt = mark_written_answer(
            attempt_id=attempt_id,
            quiz_id=quiz_id,
            user_id=user_id,
            question_id=question_id,
            is_correct=request.is_correct
        )

    except Exception:

        logger.exception("Could not save a self-marked answer")

        raise HTTPException(
            status_code=500,
            detail="Could not save your mark. Please try again."
        )

    if not attempt:
        raise HTTPException(
            status_code=404,
            detail="That written answer was not found."
        )

    return {
        "message": "Answer marked successfully",
        "attempt": attempt
    }


# ============================================================
# LIST ATTEMPTS FOR ONE QUIZ - PROTECTED
# ============================================================

@app.get("/quizzes/{quiz_id}/attempts")
def list_quiz_attempts(
    quiz_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
):

    quiz = get_quiz(
        quiz_id=quiz_id,
        user_id=user_id
    )

    if not quiz:
        raise HTTPException(
            status_code=404,
            detail="Quiz not found."
        )

    try:

        attempts = get_quiz_attempts(
            quiz_id=quiz_id,
            user_id=user_id
        )

        return {
            "total_attempts": len(attempts),
            "attempts": attempts
        }

    except Exception:

        logger.exception("Could not retrieve quiz attempts")

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve quiz attempts. Please try again."
        )


# ============================================================
# FLASHCARD GENERATION LIMITS
# ============================================================

FLASHCARD_MAX_CARDS = 25


# ============================================================
# FLASHCARD PROMPT
# ============================================================

FLASHCARD_SYSTEM_PROMPT = """
You are StudyPilot AI, generating flashcards from a student's
lecture material.

IMPORTANT RULES:

1. Base every flashcard strictly on the material provided. Do
   not invent facts, terms or numbers that are not present in it.
2. Respond with ONLY a valid JSON array - no markdown formatting,
   no code fences, no commentary before or after the JSON.
3. Every element of the array must be an object in this exact
   shape:

   {"question": "...", "answer": "..."}

4. "question" should be a short term, prompt or question.
5. "answer" should be concise (1-3 sentences) - the key fact,
   definition or explanation being tested.
6. Cover a range of distinct concepts from the material. Do not
   create multiple cards for the same idea.
""" + f"7. {JSON_MATH_RULE}\n"


# ============================================================
# PARSE AI-GENERATED FLASHCARDS JSON
# ============================================================

def parse_flashcards(raw_text: str):
    """
    Parse and validate the LLM's JSON flashcard response into a
    clean, deduplicated list of {question, answer} dicts.
    """

    text = raw_text.strip()

    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)

    text = repair_latex_escapes(text)

    try:
        data = json.loads(text)

    except json.JSONDecodeError:

        start = text.find("[")
        end = text.rfind("]")

        if start == -1 or end == -1 or end <= start:
            raise HTTPException(
                status_code=502,
                detail="Could not parse the AI-generated flashcards. Please try again."
            )

        try:
            data = json.loads(text[start:end + 1])

        except json.JSONDecodeError:
            raise HTTPException(
                status_code=502,
                detail="Could not parse the AI-generated flashcards. Please try again."
            )

    data = unwrap_json_list(data)

    if not isinstance(data, list):
        raise HTTPException(
            status_code=502,
            detail="The AI-generated flashcards were not in the expected format."
        )

    cards = []
    seen_questions = set()

    for item in data:

        if not isinstance(item, dict):
            continue

        question = str(item.get("question", "")).strip()
        answer = str(item.get("answer", "")).strip()

        if not question or not answer:
            continue

        dedupe_key = question.lower()

        if dedupe_key in seen_questions:
            continue

        seen_questions.add(dedupe_key)

        cards.append({
            "question": question,
            "answer": answer
        })

    if not cards:
        raise HTTPException(
            status_code=502,
            detail="The AI did not return any valid flashcards. Please try again."
        )

    return cards


# ============================================================
# GENERATE FLASHCARDS (MAP-REDUCE FOR LONG MATERIAL)
# ============================================================

async def generate_flashcards(
    chunks,
    num_cards: int
) -> tuple[list, str]:
    """
    Build flashcard-ready material from a document/subject's
    chunks and ask the LLM for Q/A pairs. Large material is
    first condensed through the same map-reduce summarizer used
    for /summarize, keeping the final prompt within a safe
    context size.
    """

    total_length = sum(
        len(row["text"])
        for row in chunks
    )

    if total_length <= SUMMARY_SINGLE_PASS_CHAR_LIMIT:

        material = "\n\n".join(
            f"[{row['filename']} - page {row['page']}]\n{row['text']}"
            for row in chunks
        )

    else:

        material, _ = await generate_summary(
            chunks,
            "detailed"
        )

    user_prompt = f"""
LECTURE MATERIAL:

{material}


Generate exactly {num_cards} flashcards from this material,
following the required JSON format.
"""

    raw_answer, model_used = await call_openrouter(
        [
            {
                "role": "system",
                "content": FLASHCARD_SYSTEM_PROMPT
            },
            {
                "role": "user",
                "content": user_prompt
            }
        ]
    )

    cards = parse_flashcards(raw_answer)

    return cards, model_used


# ============================================================
# GENERATE FLASHCARD DECK - PROTECTED
# ============================================================

@app.post("/flashcards")
async def create_flashcard_deck_endpoint(
    request: FlashcardRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    num_cards = max(1, min(request.num_cards, FLASHCARD_MAX_CARDS))

    subject = await run_in_threadpool(
        get_subject,
        subject_id=request.subject_id,
        user_id=user_id
    )

    if not subject:
        raise HTTPException(
            status_code=404,
            detail="Subject not found or does not belong to you."
        )

    if request.document_id is not None:

        document = await run_in_threadpool(
            get_document,
            document_id=request.document_id,
            user_id=user_id
        )

        if (
            not document
            or document["subject_id"] != subject["id"]
        ):
            raise HTTPException(
                status_code=404,
                detail="Document not found in this subject."
            )

        chunks = await run_in_threadpool(
            get_document_chunks,
            document_id=request.document_id,
            user_id=user_id
        )

        source_label = document["filename"]

    else:

        chunks = await run_in_threadpool(
            get_subject_chunks,
            subject_id=request.subject_id,
            user_id=user_id
        )

        source_label = subject["name"]

    if not chunks:
        raise HTTPException(
            status_code=400,
            detail=(
                "No study material available to generate "
                "flashcards. Upload a PDF first."
            )
        )

    cards, model_used = await generate_flashcards(
        chunks,
        num_cards
    )

    title = (
        (request.title or "").strip()
        or f"Flashcards - {source_label}"
    )

    deck = await run_in_threadpool(
        create_flashcard_deck,
        user_id=user_id,
        subject_id=request.subject_id,
        document_id=request.document_id,
        title=title,
        model_used=model_used,
        cards=cards
    )

    return {
        "message": "Flashcards generated successfully",
        "deck": deck,
        "source": source_label
    }


# ============================================================
# LIST MY FLASHCARD DECKS - PROTECTED
# ============================================================

@app.get("/flashcards")
def list_flashcard_decks(
    subject_id: int | None = None,
    document_id: int | None = None,
    user_id: int = Depends(
        get_current_user_id
    ),
    user_timezone: tzinfo = Depends(get_timezone)
):

    try:

        decks = get_flashcard_decks(
            user_id=user_id,
            day_end=end_of_day(datetime.now(timezone.utc), user_timezone),
            subject_id=subject_id,
            document_id=document_id
        )

        return {
            "total_decks": len(decks),
            "decks": decks
        }

    except Exception:

        logger.exception("Could not retrieve flashcard decks")

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve flashcard decks. Please try again."
        )


# ============================================================
# GET ONE FLASHCARD DECK - PROTECTED
# ============================================================

@app.get("/flashcards/{deck_id}")
def view_flashcard_deck(
    deck_id: int,
    user_id: int = Depends(
        get_current_user_id
    ),
    user_timezone: tzinfo = Depends(get_timezone)
):

    deck = get_flashcard_deck(
        deck_id=deck_id,
        user_id=user_id
    )

    if not deck:
        raise HTTPException(
            status_code=404,
            detail="Flashcard deck not found."
        )

    deck["cards"] = get_flashcards(
        deck_id,
        day_end=end_of_day(datetime.now(timezone.utc), user_timezone)
    )

    return {"deck": deck}


# ============================================================
# DELETE FLASHCARD DECK - PROTECTED
# ============================================================

@app.delete("/flashcards/{deck_id}")
def remove_flashcard_deck(
    deck_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        deleted = delete_flashcard_deck(
            deck_id=deck_id,
            user_id=user_id
        )

        if not deleted:
            raise HTTPException(
                status_code=404,
                detail="Flashcard deck not found."
            )

        return {
            "message": "Flashcard deck deleted successfully",
            "deck_id": deck_id
        }

    except HTTPException:
        raise

    except Exception:

        logger.exception("Could not delete flashcard deck")

        raise HTTPException(
            status_code=500,
            detail="Could not delete flashcard deck. Please try again."
        )


# ============================================================
# REVIEW A FLASHCARD (KNOWN/UNKNOWN + SM-2) - PROTECTED
# ============================================================

@app.patch("/flashcards/{deck_id}/cards/{card_id}")
def update_flashcard_status(
    deck_id: int,
    card_id: int,
    request: FlashcardStatusRequest,
    user_id: int = Depends(
        get_current_user_id
    ),
    user_timezone: tzinfo = Depends(get_timezone)
):

    try:

        card = review_flashcard(
            card_id=card_id,
            deck_id=deck_id,
            user_id=user_id,
            is_known=request.is_known,
            now=datetime.now(timezone.utc),
            timezone=user_timezone
        )

        if not card:
            raise HTTPException(
                status_code=404,
                detail="Flashcard not found."
            )

        log_activity(user_id, "flashcard_review", user_timezone)

        return {
            "message": "Flashcard updated successfully",
            "card": card
        }

    except HTTPException:
        raise

    except Exception:

        logger.exception("Could not update flashcard")

        raise HTTPException(
            status_code=500,
            detail="Could not update flashcard. Please try again."
        )


# ============================================================
# EXAM MODE LIMITS
# ============================================================

EXAM_MIN_QUESTIONS = 5
EXAM_MAX_QUESTIONS = 25
EXAM_WEAK_TOPIC_THRESHOLD = 70.0


# ============================================================
# START EXAM MODE - PROTECTED
# ============================================================

@app.post("/exam")
async def start_exam(
    request: ExamRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    num_questions = max(
        EXAM_MIN_QUESTIONS,
        min(request.num_questions, EXAM_MAX_QUESTIONS)
    )

    subject = await run_in_threadpool(
        get_subject,
        subject_id=request.subject_id,
        user_id=user_id
    )

    if not subject:
        raise HTTPException(
            status_code=404,
            detail="Subject not found or does not belong to you."
        )

    chunks = await run_in_threadpool(
        get_subject_chunks,
        subject_id=request.subject_id,
        user_id=user_id
    )

    if not chunks:
        raise HTTPException(
            status_code=400,
            detail=(
                "No study material available to generate an "
                "exam. Upload a PDF first."
            )
        )

    # Exam mode is mostly auto-gradable MCQs, with a handful of
    # written questions for depth.
    num_mcq = max(1, round(num_questions * 0.8))
    num_written = num_questions - num_mcq

    weak_topics = await run_in_threadpool(
        get_weak_topics,
        user_id=user_id,
        subject_id=request.subject_id,
        limit=5
    )

    focus_topics = [
        row["topic"]
        for row in weak_topics
        if row["accuracy_percent"] is not None
        and float(row["accuracy_percent"]) < EXAM_WEAK_TOPIC_THRESHOLD
    ]

    questions, model_used = await generate_quiz_questions(
        chunks,
        num_mcq,
        num_written,
        exam_mode=True,
        focus_topics=focus_topics
    )

    quiz = await run_in_threadpool(
        create_quiz,
        user_id=user_id,
        subject_id=request.subject_id,
        document_id=None,
        title=f"Exam - {subject['name']}",
        model_used=model_used,
        questions=questions,
        is_exam=True,
        time_limit_minutes=request.time_limit_minutes
    )

    return {
        "message": "Exam generated successfully",
        "quiz": public_quiz_view(quiz),
        "source": subject["name"],
        "focus_topics": focus_topics
    }


# ============================================================
# PROGRESS DASHBOARD - PROTECTED
# ============================================================

@app.get("/progress")
def view_progress(
    user_id: int = Depends(
        get_current_user_id
    ),
    user_timezone: tzinfo = Depends(get_timezone)
):

    try:

        overview = get_progress_overview(
            user_id,
            day_end=end_of_day(datetime.now(timezone.utc), user_timezone)
        )

        recent_attempts = get_recent_quiz_attempts(
            user_id=user_id,
            limit=10
        )

        subject_breakdown = get_subject_score_breakdown(user_id)

        weak_topics = get_weak_topics(
            user_id=user_id,
            limit=8
        )

        return {
            "overview": overview,
            "recent_attempts": recent_attempts,
            "subject_breakdown": subject_breakdown,
            "weak_topics": weak_topics,
            "activity": activity_summary(user_id, user_timezone)
        }

    except Exception:

        logger.exception("Could not load progress")

        raise HTTPException(
            status_code=500,
            detail="Could not load progress. Please try again."
        )


# ============================================================
# SAVE A QUESTION (BOOKMARK) - PROTECTED
# ============================================================

@app.post("/saved-questions")
def add_saved_question(
    request: SavedQuestionRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    question = request.question.strip()
    answer = request.answer.strip()

    if not question or not answer:
        raise HTTPException(
            status_code=400,
            detail="Both a question and an answer are required."
        )

    # Without this check a user could link someone else's
    # subject and read its name back through the list endpoint.
    if request.subject_id is not None:

        subject = get_subject(
            subject_id=request.subject_id,
            user_id=user_id
        )

        if not subject:
            raise HTTPException(
                status_code=404,
                detail="Subject not found or does not belong to you."
            )

    try:

        saved_question, created = save_question(
            user_id=user_id,
            subject_id=request.subject_id,
            source_type=request.source_type,
            question=question,
            answer=answer,
            citations=(
                [
                    citation.model_dump(exclude_none=True)
                    for citation in request.citations
                ]
                if request.citations
                else None
            )
        )

        return {
            "message": (
                "Question saved successfully"
                if created
                else "Question was already saved - bookmark updated"
            ),
            "already_saved": not created,
            "saved_question": saved_question
        }

    except Exception:

        logger.exception("Could not save question")

        raise HTTPException(
            status_code=500,
            detail="Could not save question. Please try again."
        )


# ============================================================
# LIST SAVED QUESTIONS - PROTECTED
# ============================================================

@app.get("/saved-questions")
def list_saved_questions(
    subject_id: int | None = None,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        saved_questions = get_saved_questions(
            user_id=user_id,
            subject_id=subject_id
        )

        return {
            "total_saved_questions": len(saved_questions),
            "saved_questions": saved_questions
        }

    except Exception:

        logger.exception("Could not retrieve saved questions")

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve saved questions. Please try again."
        )


# ============================================================
# DELETE SAVED QUESTION - PROTECTED
# ============================================================

@app.delete("/saved-questions/{item_id}")
def remove_saved_question(
    item_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        deleted = delete_saved_question(
            item_id=item_id,
            user_id=user_id
        )

        if not deleted:
            raise HTTPException(
                status_code=404,
                detail="Saved question not found."
            )

        return {
            "message": "Saved question removed successfully",
            "saved_question_id": item_id
        }

    except HTTPException:
        raise

    except Exception:

        logger.exception("Could not remove saved question")

        raise HTTPException(
            status_code=500,
            detail="Could not remove saved question. Please try again."
        )


# ============================================================
# LIST MY DOCUMENTS
# ============================================================

@app.get("/documents")
def list_documents(
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        documents = get_documents(
            user_id
        )


        return {
            "total_documents":
                len(
                    documents
                ),

            "documents":
                documents
        }


    except Exception:

        logger.exception("Could not retrieve documents")

        raise HTTPException(
            status_code=500,
            detail="Could not retrieve documents. Please try again."
        )


# ============================================================
# MOVE A DOCUMENT TO ANOTHER SUBJECT
# ============================================================

@app.patch("/documents/{document_id}")
def edit_document(
    document_id: int,
    request: MoveDocumentRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    document = move_document(
        document_id=document_id,
        user_id=user_id,
        subject_id=request.subject_id
    )

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document or subject not found."
        )

    return {
        "message": "Document moved successfully",
        "document": document
    }


# ============================================================
# DELETE ONE DOCUMENT
# ============================================================

@app.delete("/documents/{document_id}")
def remove_document(
    document_id: int,

    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        deleted = delete_document(
            document_id=
                document_id,

            user_id=
                user_id
        )


        if not deleted:

            raise HTTPException(
                status_code=404,
                detail=(
                    "Document not found or "
                    "you do not have permission "
                    "to delete it."
                )
            )


        storage.delete_document_file(
            user_id,
            document_id
        )


        return {
            "message":
                "Document deleted successfully",

            "document_id":
                document_id
        }


    except HTTPException:

        raise


    except Exception:

        logger.exception("Could not delete document")

        raise HTTPException(
            status_code=500,
            detail="Could not delete document. Please try again."
        )


# ============================================================
# CLEAR MY KNOWLEDGE BASE
# ============================================================

@app.delete("/documents")
def clear_documents(
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        clear_database(
            user_id
        )

        storage.delete_user_files(
            user_id
        )


        return {
            "message":
                (
                    "Your StudyPilot knowledge base "
                    "was cleared successfully"
                )
        }


    except Exception:

        logger.exception("Could not clear knowledge base")

        raise HTTPException(
            status_code=500,
            detail="Could not clear knowledge base. Please try again."
        )

# ============================================================
# SERVE ORIGINAL PDF - PROTECTED
# ============================================================

@app.get("/documents/{document_id}/file")
def download_document_file(
    document_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
):

    document = get_document(
        document_id=document_id,
        user_id=user_id
    )

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    path = storage.resolve_stored_path(
        document["file_path"]
    )

    if path is None:
        raise HTTPException(
            status_code=404,
            detail=(
                "The original PDF isn't stored for this document "
                "(it was uploaded before files were kept). "
                "Use the page text preview instead."
            )
        )

    # inline: open in the browser's PDF viewer, not as a download
    return FileResponse(
        path,
        media_type="application/pdf",
        filename=document["filename"],
        content_disposition_type="inline",
        headers={"Cache-Control": "private, no-store"}
    )


# ============================================================
# PAGE PICTURES - PROTECTED
# ============================================================

# Wide enough to read on a sharp screen. A very tall page is kept to a
# sensible number of pixels instead.
MAX_PAGE_IMAGE_WIDTH = 2000
MAX_PAGE_IMAGE_PIXELS = 8_000_000


@contextmanager
def open_stored_page(
    document_id: int,
    page_number: int,
    user_id: int
):
    """
    Open one page of a stored PDF. 404 if the document isn't theirs,
    the original wasn't kept, or there is no such page.
    """

    document = get_document(
        document_id=document_id,
        user_id=user_id
    )

    path = document and storage.resolve_stored_path(document["file_path"])

    if not path or not 1 <= page_number <= document["total_pages"]:
        raise HTTPException(
            status_code=404,
            detail="There is no picture of this page."
        )

    with _pymupdf_lock, pymupdf.open(path, filetype="pdf") as pdf:
        yield pdf[page_number - 1]


def find_passage(
    page,
    passage: str
) -> list[dict]:
    """
    Where a passage is on a page: one box per line, as fractions of
    the page's width and height. Spaces are ignored, since the stored
    text has had its line breaks taken out. Empty if it isn't there.
    """

    wanted = "".join(passage.split())
    words = page.get_text("words")
    text = "".join("".join(word[4].split()) for word in words)
    start = text.find(wanted) if wanted else -1

    if start == -1:
        return []

    end = start + len(wanted)
    lines = {}
    position = 0

    for word in words:
        length = len("".join(word[4].split()))

        if position < end and position + length > start:
            box = pymupdf.Rect(word[:4])
            line = (word[5], word[6])
            lines[line] = lines[line] | box if line in lines else box

        position += length

    # A turned page is measured as it was before turning
    boxes = [box * page.rotation_matrix for box in lines.values()]

    return [
        {
            "x": box.x0 / page.rect.width,
            "y": box.y0 / page.rect.height,
            "width": box.width / page.rect.width,
            "height": box.height / page.rect.height
        }
        for box in boxes
    ]


@app.get("/documents/{document_id}/pages/{page_number}/image")
def view_page_image(
    document_id: int,
    page_number: int,
    width: int = 1200,
    user_id: int = Depends(
        get_current_user_id
    )
):

    width = max(80, min(width, MAX_PAGE_IMAGE_WIDTH))

    with open_stored_page(document_id, page_number, user_id) as page:
        size = page.rect
        zoom = min(
            width / size.width,
            (MAX_PAGE_IMAGE_PIXELS / (size.width * size.height)) ** 0.5
        )
        image = page.get_pixmap(
            matrix=pymupdf.Matrix(zoom, zoom),
            alpha=False
        ).pil_tobytes(format="WEBP", quality=85)

    return Response(
        image,
        media_type="image/webp",
        headers={"Cache-Control": "private, no-store"}
    )


@app.post("/documents/{document_id}/pages/{page_number}/highlight")
def locate_passage(
    document_id: int,
    page_number: int,
    request: HighlightRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    with open_stored_page(document_id, page_number, user_id) as page:
        return {
            "boxes": find_passage(page, request.text)
        }


# ============================================================
# PAGE TEXT PREVIEW - PROTECTED
# ============================================================

def merge_overlapping_chunks(
    texts: list[str]
) -> str:
    """
    Rebuild a page's text from its chunks. create_chunks overlaps
    neighbouring chunks by ~200 characters, so plain joining would
    repeat text; instead each chunk is appended after the longest
    overlap with what came before.
    """

    merged = ""

    for text in texts:

        if not merged:
            merged = text
            continue

        overlap = 0

        # Real overlaps are ~200 chars; demanding at least 20
        # avoids gluing on a coincidental short match.
        for size in range(min(len(merged), len(text), 300), 19, -1):
            if merged.endswith(text[:size]):
                overlap = size
                break

        merged += text[overlap:] if overlap else f" {text}"

    return merged


@app.get("/documents/{document_id}/pages/{page_number}")
def view_document_page(
    document_id: int,
    page_number: int,
    user_id: int = Depends(
        get_current_user_id
    )
):

    document = get_document(
        document_id=document_id,
        user_id=user_id
    )

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    if page_number < 1 or page_number > document["total_pages"]:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Page {page_number} doesn't exist - this document "
                f"has {document['total_pages']} page(s)."
            )
        )

    chunks = get_document_page_chunks(
        document_id=document_id,
        user_id=user_id,
        page=page_number
    )

    return {
        "document_id": document["id"],
        "filename": document["filename"],
        "page": page_number,
        "total_pages": document["total_pages"],
        "text": merge_overlapping_chunks(
            [chunk["text"] for chunk in chunks]
        ),
        "has_file": storage.resolve_stored_path(
            document["file_path"]
        ) is not None
    }
