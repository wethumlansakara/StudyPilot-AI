from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from fastapi import (
    FastAPI,
    UploadFile,
    File,
    HTTPException,
    Depends
)

from pydantic import BaseModel
from typing import Literal
from pathlib import Path
from dotenv import load_dotenv

import pymupdf
import io
import json
import re
import os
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
    hash_password,
    verify_password,
    create_access_token,
    get_current_user_id
)


# ============================================================
# DATABASE
# ============================================================

from database import (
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
    delete_subject,
    get_document,
    get_document_chunks,
    get_subject_chunks,
    save_summary,
    get_summaries,
    get_summary,
    delete_summary,
    create_quiz,
    get_quiz,
    get_quiz_questions,
    get_quizzes,
    delete_quiz,
    save_quiz_attempt,
    get_quiz_attempts,
    create_flashcard_deck,
    get_flashcard_deck,
    get_flashcards,
    get_flashcard_decks,
    delete_flashcard_deck,
    set_flashcard_known,
    sync_admin_flag,
    get_admin_stats,
    get_all_users,
    get_progress_overview,
    get_recent_quiz_attempts,
    get_subject_score_breakdown,
    get_weak_topics,
    get_user_password_hash,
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
# ENVIRONMENT
# ============================================================

load_dotenv()

OPENROUTER_API_KEY = os.getenv(
    "OPENROUTER_API_KEY"
)

if not OPENROUTER_API_KEY:
    print(
        "WARNING: OPENROUTER_API_KEY "
        "was not found."
    )

# Comma-separated list of emails that should be treated as
# StudyPilot admins. Checked (and synced onto the users table)
# at register/login time, so promoting an admin is just adding
# their email here and having them log back in.
ADMIN_EMAILS = {
    email.strip().lower()
    for email in os.getenv("ADMIN_EMAILS", "").split(",")
    if email.strip()
}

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
# FASTAPI
# ============================================================

app = FastAPI(
    title="StudyPilot AI API",
    description=(
        "AI-powered study and "
        "exam preparation assistant"
    ),
    version="2.4.0"
)

# ============================================================
# CORS - FRONTEND CONNECTION
# ============================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    # Same-WiFi phone/tablet access to the local dev server, on
    # whatever private IP the router currently gives this PC.
    allow_origin_regex=(
        r"http://(192\.168|10|172\.(1[6-9]|2\d|3[01]))"
        r"(\.\d{1,3}){2,3}:5173"
    ),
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
    name: str
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


class DeleteAccountRequest(BaseModel):
    password: str


class SubjectRequest(BaseModel):
    name: str
    description: str | None = None


class SearchRequest(BaseModel):
    question: str
    subject_id: int
    top_k: int = 3


class AskRequest(BaseModel):
    question: str
    subject_id: int | None = None
    document_id: int | None = None
    top_k: int = 3


class SummaryRequest(BaseModel):
    subject_id: int
    document_id: int | None = None
    summary_type: str = "short"


class QuizRequest(BaseModel):
    subject_id: int
    document_id: int | None = None
    title: str | None = None
    num_mcq: int = 5
    num_written: int = 2
    # Weak topic to drill: every question targets it
    focus_topic: str | None = None


class QuizAnswerItem(BaseModel):
    question_id: int
    answer: str = ""


class QuizAttemptRequest(BaseModel):
    answers: list[QuizAnswerItem]


class FlashcardRequest(BaseModel):
    subject_id: int
    document_id: int | None = None
    title: str | None = None
    num_cards: int = 10


class FlashcardStatusRequest(BaseModel):
    is_known: bool


class ExamRequest(BaseModel):
    subject_id: int
    num_questions: int = 15


class SavedQuestionCitation(BaseModel):
    filename: str
    page: int


class SavedQuestionRequest(BaseModel):
    subject_id: int | None = None
    source_type: Literal["ai_chat", "quiz"] = "ai_chat"
    question: str
    answer: str
    citations: list[SavedQuestionCitation] | None = None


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
            password_hash=password_hash,
            is_admin=email in ADMIN_EMAILS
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


    except ValueError as e:

        raise HTTPException(
            status_code=409,
            detail=str(e)
        )


    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not create account: "
                f"{str(e)}"
            )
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
    # Keep the admin flag in sync with the ADMIN_EMAILS allowlist,
    # so adding/removing an email there takes effect on next login
    # ------------------------------------------------------------

    should_be_admin = email in ADMIN_EMAILS

    if user["is_admin"] != should_be_admin:
        sync_admin_flag(
            user_id=user["id"],
            should_be_admin=should_be_admin
        )
        user["is_admin"] = should_be_admin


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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve platform stats: {str(e)}"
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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve users: {str(e)}"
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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not delete user: {str(e)}"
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


    except ValueError as e:

        raise HTTPException(
            status_code=409,
            detail=str(e)
        )


    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not create subject: "
                f"{str(e)}"
            )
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


    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not retrieve subjects: "
                f"{str(e)}"
            )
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


    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not retrieve subject: "
                f"{str(e)}"
            )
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


    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not delete subject: "
                f"{str(e)}"
            )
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
# UPLOAD PDF TO SUBJECT - PROTECTED
# ============================================================

@app.post("/upload-pdf")
async def upload_pdf(
    subject_id: int | None = None,
    file: UploadFile = File(...),

    user_id: int = Depends(
        get_current_user_id
    )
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


    document = None


    try:

        # ----------------------------------------------------
        # Read PDF
        # ----------------------------------------------------

        pdf_bytes = await file.read()


        if not pdf_bytes:

            raise HTTPException(
                status_code=400,
                detail="Uploaded PDF is empty."
            )


        document = pymupdf.open(
            stream=io.BytesIO(pdf_bytes),
            filetype="pdf"
        )


        total_pages = len(document)


        if total_pages == 0:

            raise HTTPException(
                status_code=400,
                detail="PDF does not contain any pages."
            )


        new_chunks = []


        # ----------------------------------------------------
        # Extract page text
        # ----------------------------------------------------

        for page_number, page in enumerate(
            document,
            start=1
        ):

            raw_text = page.get_text(
                "text"
            )

            cleaned_text = clean_text(
                raw_text
            )

            page_chunks = create_chunks(
                cleaned_text
            )


            for chunk_number, chunk in enumerate(
                page_chunks,
                start=1
            ):

                new_chunks.append(
                    {
                        "filename": file.filename,
                        "page": page_number,
                        "chunk": chunk_number,
                        "text": chunk
                    }
                )


        # ----------------------------------------------------
        # Check readable text
        # ----------------------------------------------------

        if not new_chunks:

            raise HTTPException(
                status_code=400,
                detail=(
                    "No readable text was found "
                    "in this PDF. The PDF may "
                    "contain scanned images."
                )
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

        except Exception as e:
            storage.delete_document_file(user_id, document_id)

            print(
                f"WARNING: could not store PDF for document "
                f"{document_id}: {e}"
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


    except ValueError as e:

        raise HTTPException(
            status_code=409,
            detail=str(e)
        )


    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not process PDF: "
                f"{str(e)}"
            )
        )


    finally:

        if document is not None:
            document.close()

        await file.close()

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

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=(
                "Semantic search failed: "
                f"{str(e)}"
            )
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

    # Upstream provider failures can arrive as HTTP 200 + an error body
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
            detail="OpenRouter API key is not configured."
        )

    models = [OPENROUTER_MODEL]

    if OPENROUTER_FALLBACK_MODEL and OPENROUTER_FALLBACK_MODEL != OPENROUTER_MODEL:
        models.append(OPENROUTER_FALLBACK_MODEL)

    async with httpx.AsyncClient(timeout=timeout) as client:

        for index, model in enumerate(models):

            has_fallback = index < len(models) - 1

            try:
                return await request_completion(client, model, messages)

            except OpenRouterError as e:
                if not has_fallback or e.status_code not in OPENROUTER_FALLBACK_STATUSES:
                    raise HTTPException(
                        status_code=e.status_code,
                        detail=f"OpenRouter error ({model}): {e.detail}"
                    )

                print(
                    f"WARNING: OpenRouter model {model} failed "
                    f"({e.status_code}); retrying with {models[index + 1]}"
                )

            except httpx.TimeoutException:
                if not has_fallback:
                    raise HTTPException(
                        status_code=504,
                        detail="OpenRouter request timed out. Please try again."
                    )

                print(
                    f"WARNING: OpenRouter model {model} timed out; "
                    f"retrying with {models[index + 1]}"
                )

            except httpx.RequestError as e:
                # A network problem would hit the fallback too
                raise HTTPException(
                    status_code=502,
                    detail=f"Could not connect to OpenRouter: {str(e)}"
                )


# ============================================================
# ASK AI BY SUBJECT - PROTECTED
# ============================================================

@app.post("/ask")
async def ask_ai(
    request: AskRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    if not OPENROUTER_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="OpenRouter API key is not configured."
        )

    # --------------------------------------------------------
    # Resolve scope: one document > one subject > everything
    # the user owns. Each is independently ownership-checked.
    # --------------------------------------------------------

    subject = None
    document = None

    if request.document_id is not None:

        document = get_document(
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

        subject = get_subject(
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

    relevant_chunks = retrieve_chunks(
        question=request.question,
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

    context_parts = []

    for item in relevant_chunks:
        context_parts.append(
            f"""
SOURCE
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

    try:
        answer, model_used = await call_openrouter(
            [
                {
                    "role": "system",
                    "content": system_prompt
                },
                {
                    "role": "user",
                    "content": user_prompt
                }
            ]
        )

        # One citation per document page, carrying the passage the
        # answer was grounded in so the viewer can show it.
        sources = []
        seen_sources = set()

        for item in relevant_chunks:
            source_key = (item["document_id"], item["page"])

            if source_key not in seen_sources:
                seen_sources.add(source_key)
                sources.append(
                    {
                        "document_id": item["document_id"],
                        "filename": item["filename"],
                        "page": item["page"],
                        "snippet": item["text"]
                    }
                )

        return {
            "question": request.question,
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
            ),
            "answer": answer,
            "model_used": model_used,
            "sources": sources,
            "subject_filtered": True,
            "private_to_user": True
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not generate AI answer: {str(e)}"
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
"""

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

    subject = get_subject(
        subject_id=request.subject_id,
        user_id=user_id
    )

    if not subject:
        raise HTTPException(
            status_code=404,
            detail="Subject not found or does not belong to you."
        )

    if request.document_id is not None:

        document = get_document(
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

        chunks = get_document_chunks(
            document_id=request.document_id,
            user_id=user_id
        )

        source_label = document["filename"]

    else:

        chunks = get_subject_chunks(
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

    summary = save_summary(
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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve summaries: {str(e)}"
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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not delete summary: {str(e)}"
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
"""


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


def parse_quiz_questions(raw_text: str):
    """
    Parse and validate the LLM's JSON quiz response into a clean
    list of question dicts, discarding any malformed entries.
    """

    text = raw_text.strip()

    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)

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
    """

    return {
        "id": quiz["id"],
        "user_id": quiz["user_id"],
        "subject_id": quiz["subject_id"],
        "document_id": quiz["document_id"],
        "title": quiz["title"],
        "is_exam": quiz["is_exam"],
        "created_at": quiz["created_at"],
        "questions": [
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

    subject = get_subject(
        subject_id=request.subject_id,
        user_id=user_id
    )

    if not subject:
        raise HTTPException(
            status_code=404,
            detail="Subject not found or does not belong to you."
        )

    if request.document_id is not None:

        document = get_document(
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

        chunks = get_document_chunks(
            document_id=request.document_id,
            user_id=user_id
        )

        source_label = document["filename"]

    else:

        chunks = get_subject_chunks(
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

    quiz = create_quiz(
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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve quizzes: {str(e)}"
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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not delete quiz: {str(e)}"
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
            answer_rows=answer_rows
        )

        attempt["breakdown"] = breakdown

        return {
            "message": "Quiz attempt graded successfully",
            "attempt": attempt
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not save quiz attempt: {str(e)}"
        )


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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve quiz attempts: {str(e)}"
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
"""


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

    subject = get_subject(
        subject_id=request.subject_id,
        user_id=user_id
    )

    if not subject:
        raise HTTPException(
            status_code=404,
            detail="Subject not found or does not belong to you."
        )

    if request.document_id is not None:

        document = get_document(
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

        chunks = get_document_chunks(
            document_id=request.document_id,
            user_id=user_id
        )

        source_label = document["filename"]

    else:

        chunks = get_subject_chunks(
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

    deck = create_flashcard_deck(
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
    )
):

    try:

        decks = get_flashcard_decks(
            user_id=user_id,
            subject_id=subject_id,
            document_id=document_id
        )

        return {
            "total_decks": len(decks),
            "decks": decks
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve flashcard decks: {str(e)}"
        )


# ============================================================
# GET ONE FLASHCARD DECK - PROTECTED
# ============================================================

@app.get("/flashcards/{deck_id}")
def view_flashcard_deck(
    deck_id: int,
    user_id: int = Depends(
        get_current_user_id
    )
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

    deck["cards"] = get_flashcards(deck_id)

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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not delete flashcard deck: {str(e)}"
        )


# ============================================================
# MARK FLASHCARD KNOWN/UNKNOWN - PROTECTED
# ============================================================

@app.patch("/flashcards/{deck_id}/cards/{card_id}")
def update_flashcard_status(
    deck_id: int,
    card_id: int,
    request: FlashcardStatusRequest,
    user_id: int = Depends(
        get_current_user_id
    )
):

    try:

        card = set_flashcard_known(
            card_id=card_id,
            deck_id=deck_id,
            user_id=user_id,
            is_known=request.is_known
        )

        if not card:
            raise HTTPException(
                status_code=404,
                detail="Flashcard not found."
            )

        return {
            "message": "Flashcard updated successfully",
            "card": card
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not update flashcard: {str(e)}"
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

    subject = get_subject(
        subject_id=request.subject_id,
        user_id=user_id
    )

    if not subject:
        raise HTTPException(
            status_code=404,
            detail="Subject not found or does not belong to you."
        )

    chunks = get_subject_chunks(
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

    weak_topics = get_weak_topics(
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

    quiz = create_quiz(
        user_id=user_id,
        subject_id=request.subject_id,
        document_id=None,
        title=f"Exam - {subject['name']}",
        model_used=model_used,
        questions=questions,
        is_exam=True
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
    )
):

    try:

        overview = get_progress_overview(user_id)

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
            "weak_topics": weak_topics
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not load progress: {str(e)}"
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
                [citation.model_dump() for citation in request.citations]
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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not save question: {str(e)}"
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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not retrieve saved questions: {str(e)}"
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

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Could not remove saved question: {str(e)}"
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


    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not retrieve documents: "
                f"{str(e)}"
            )
        )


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


    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not delete document: "
                f"{str(e)}"
            )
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


    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not clear knowledge base: "
                f"{str(e)}"
            )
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
