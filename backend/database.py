import atexit
import os
import threading

import numpy as np
import psycopg

from dotenv import load_dotenv
from psycopg.rows import dict_row
from psycopg.types.json import Json
from psycopg_pool import ConnectionPool
from pgvector.psycopg import register_vector

from study import schedule_review


# ============================================================
# ENVIRONMENT VARIABLES
# ============================================================

load_dotenv()

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = os.getenv("DB_PORT", "5432")
DB_NAME = os.getenv("DB_NAME", "studypilot")
DB_USER = os.getenv("DB_USER", "postgres")
DB_PASSWORD = os.getenv("DB_PASSWORD")

# Connections kept open and shared between requests. A request that
# finds all of them busy waits up to DB_POOL_TIMEOUT_SECONDS.
DB_POOL_MIN_SIZE = int(os.getenv("DB_POOL_MIN_SIZE", "1"))
DB_POOL_MAX_SIZE = int(os.getenv("DB_POOL_MAX_SIZE", "10"))
DB_POOL_TIMEOUT_SECONDS = float(os.getenv("DB_POOL_TIMEOUT_SECONDS", "30"))


class ConflictError(ValueError):
    """
    A request that clashes with existing data. The message is written
    for the user, so it is safe to return in an API response.
    """


# ============================================================
# DATABASE CONNECTION
# ============================================================

def _ensure_vector_extension():
    """
    Create the pgvector extension if it doesn't exist yet.

    Must run over a plain connection (no register_vector) since the
    `vector` type doesn't exist in the database's type catalog until
    this statement has been executed at least once.
    """

    connection = psycopg.connect(
        host=DB_HOST,
        port=DB_PORT,
        dbname=DB_NAME,
        user=DB_USER,
        password=DB_PASSWORD,
    )

    try:
        with connection.cursor() as cursor:
            cursor.execute("CREATE EXTENSION IF NOT EXISTS vector;")
        connection.commit()
    finally:
        connection.close()


class PooledConnection(psycopg.Connection):
    """
    A connection whose close() hands it back to the pool.
    """

    def close(self):
        # Even a SELECT opens a transaction. End it here, so read-only
        # queries don't go back to the pool with one still open.
        if (
            not self.closed
            and self.info.transaction_status
            != psycopg.pq.TransactionStatus.IDLE
        ):
            try:
                self.rollback()
            except psycopg.Error:
                # A broken connection: the pool discards and replaces it
                pass

        super().close()


_pool = None
_pool_lock = threading.Lock()


def _get_pool():
    """
    Return the shared connection pool, opening it on first use.
    """

    global _pool

    with _pool_lock:
        if _pool is None:
            _pool = ConnectionPool(
                kwargs={
                    "host": DB_HOST,
                    "port": DB_PORT,
                    "dbname": DB_NAME,
                    "user": DB_USER,
                    "password": DB_PASSWORD,
                    "row_factory": dict_row
                },
                connection_class=PooledConnection,
                min_size=DB_POOL_MIN_SIZE,
                max_size=max(DB_POOL_MIN_SIZE, DB_POOL_MAX_SIZE),
                timeout=DB_POOL_TIMEOUT_SECONDS,
                # Enable pgvector Python support
                configure=register_vector,
                # Replace connections that died, e.g. when PostgreSQL
                # was restarted
                check=ConnectionPool.check_connection,
                close_returns=True,
                name="studypilot",
                open=True
            )

        return _pool


def close_pool():
    """
    Close every pooled connection. The next query opens a new pool.
    """

    global _pool

    with _pool_lock:
        pool, _pool = _pool, None

    if pool is not None:
        pool.close()


atexit.register(close_pool)


def get_connection():
    """
    Borrow a PostgreSQL connection from the pool. Call close() when
    done (every function below does, in `finally`) to return it.
    """

    return _get_pool().getconn()


# ============================================================
# INITIALIZE DATABASE
# ============================================================

def init_database():
    """
    Create StudyPilot database tables if they do not already exist.
    """

    _ensure_vector_extension()

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            # ------------------------------------------------
            # USERS
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id SERIAL PRIMARY KEY,
                    name VARCHAR(150) NOT NULL,
                    email VARCHAR(255) UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL,
                    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
                );
                """
            )

            # Added after the initial release, so existing
            # installs need it backfilled onto the users table.
            cursor.execute(
                """
                ALTER TABLE users
                ADD COLUMN IF NOT EXISTS is_admin
                BOOLEAN NOT NULL DEFAULT FALSE;
                """
            )

            # ------------------------------------------------
            # SUBJECTS
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS subjects (
                    id SERIAL PRIMARY KEY,

                    user_id INTEGER NOT NULL
                        REFERENCES users(id)
                        ON DELETE CASCADE,

                    name VARCHAR(255) NOT NULL,
                    description TEXT,

                    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
                );
                """
            )

            # ------------------------------------------------
            # DOCUMENTS
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    id SERIAL PRIMARY KEY,

                    user_id INTEGER NOT NULL
                        REFERENCES users(id)
                        ON DELETE CASCADE,

                    subject_id INTEGER
                        REFERENCES subjects(id)
                        ON DELETE CASCADE,

                    filename TEXT NOT NULL,
                    total_pages INTEGER NOT NULL,

                    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
                );
                """
            )

            # Original PDF on disk, relative to backend/uploads.
            # NULL for documents uploaded before files were kept.
            cursor.execute(
                """
                ALTER TABLE documents
                ADD COLUMN IF NOT EXISTS file_path TEXT;
                """
            )

            # ------------------------------------------------
            # CHUNKS
            # ------------------------------------------------
            # all-MiniLM-L6-v2 = 384 dimensions
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS chunks (
                    id BIGSERIAL PRIMARY KEY,

                    document_id INTEGER NOT NULL
                        REFERENCES documents(id)
                        ON DELETE CASCADE,

                    page INTEGER NOT NULL,
                    chunk_number INTEGER NOT NULL,
                    text TEXT NOT NULL,

                    embedding VECTOR(384) NOT NULL,

                    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
                );
                """
            )

            # ------------------------------------------------
            # INDEXES
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_chunks_document_id
                ON chunks(document_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_documents_user_id
                ON documents(user_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_documents_subject_id
                ON documents(subject_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_subjects_user_id
                ON subjects(user_id);
                """
            )

            # ------------------------------------------------
            # SUMMARIES
            # ------------------------------------------------
            # document_id is NULL for a subject-wide summary
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS summaries (
                    id SERIAL PRIMARY KEY,

                    user_id INTEGER NOT NULL
                        REFERENCES users(id)
                        ON DELETE CASCADE,

                    subject_id INTEGER NOT NULL
                        REFERENCES subjects(id)
                        ON DELETE CASCADE,

                    document_id INTEGER
                        REFERENCES documents(id)
                        ON DELETE CASCADE,

                    summary_type VARCHAR(20) NOT NULL,
                    content TEXT NOT NULL,
                    model_used TEXT,

                    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
                );
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_summaries_user_id
                ON summaries(user_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_summaries_subject_id
                ON summaries(subject_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_summaries_document_id
                ON summaries(document_id);
                """
            )

            # ------------------------------------------------
            # QUIZZES
            # ------------------------------------------------
            # document_id is NULL for a subject-wide quiz
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS quizzes (
                    id SERIAL PRIMARY KEY,

                    user_id INTEGER NOT NULL
                        REFERENCES users(id)
                        ON DELETE CASCADE,

                    subject_id INTEGER NOT NULL
                        REFERENCES subjects(id)
                        ON DELETE CASCADE,

                    document_id INTEGER
                        REFERENCES documents(id)
                        ON DELETE CASCADE,

                    title TEXT NOT NULL,
                    model_used TEXT,

                    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
                );
                """
            )

            # Added after the initial release, so existing
            # installs need it backfilled onto the quizzes table.
            cursor.execute(
                """
                ALTER TABLE quizzes
                ADD COLUMN IF NOT EXISTS is_exam
                BOOLEAN NOT NULL DEFAULT FALSE;
                """
            )

            # Timed exams. started_at and expires_at are only set
            # while the student is sitting one.
            cursor.execute(
                """
                ALTER TABLE quizzes
                ADD COLUMN IF NOT EXISTS time_limit_minutes INTEGER,
                ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
                ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
                """
            )

            # ------------------------------------------------
            # QUIZ QUESTIONS
            # ------------------------------------------------
            # options is NULL for written questions
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS quiz_questions (
                    id SERIAL PRIMARY KEY,

                    quiz_id INTEGER NOT NULL
                        REFERENCES quizzes(id)
                        ON DELETE CASCADE,

                    order_index INTEGER NOT NULL,
                    question_type VARCHAR(20) NOT NULL,
                    question_text TEXT NOT NULL,

                    options JSONB,
                    correct_answer TEXT NOT NULL,
                    explanation TEXT
                );
                """
            )

            # Added after the initial release, so existing
            # installs need it backfilled onto quiz_questions.
            # Used to aggregate weak-topic analytics.
            cursor.execute(
                """
                ALTER TABLE quiz_questions
                ADD COLUMN IF NOT EXISTS topic TEXT;
                """
            )

            # ------------------------------------------------
            # QUIZ ATTEMPTS
            # ------------------------------------------------
            # score_percent is NULL when a quiz has no
            # auto-gradable (mcq) questions
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS quiz_attempts (
                    id SERIAL PRIMARY KEY,

                    quiz_id INTEGER NOT NULL
                        REFERENCES quizzes(id)
                        ON DELETE CASCADE,

                    user_id INTEGER NOT NULL
                        REFERENCES users(id)
                        ON DELETE CASCADE,

                    total_questions INTEGER NOT NULL,
                    graded_questions INTEGER NOT NULL,
                    correct_count INTEGER NOT NULL,
                    score_percent NUMERIC(5, 2),

                    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
                );
                """
            )

            # Handed in after a timed exam had run out
            cursor.execute(
                """
                ALTER TABLE quiz_attempts
                ADD COLUMN IF NOT EXISTS submitted_late
                BOOLEAN NOT NULL DEFAULT FALSE;
                """
            )

            # ------------------------------------------------
            # QUIZ ATTEMPT ANSWERS
            # ------------------------------------------------
            # is_correct is NULL for written (ungraded) answers
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS quiz_attempt_answers (
                    id SERIAL PRIMARY KEY,

                    attempt_id INTEGER NOT NULL
                        REFERENCES quiz_attempts(id)
                        ON DELETE CASCADE,

                    question_id INTEGER NOT NULL
                        REFERENCES quiz_questions(id)
                        ON DELETE CASCADE,

                    user_answer TEXT,
                    is_correct BOOLEAN
                );
                """
            )

            # ------------------------------------------------
            # QUIZ INDEXES
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_quizzes_user_id
                ON quizzes(user_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_quizzes_subject_id
                ON quizzes(subject_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_quiz_questions_quiz_id
                ON quiz_questions(quiz_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz_id
                ON quiz_attempts(quiz_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_quiz_attempts_user_id
                ON quiz_attempts(user_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_quiz_attempt_answers_attempt_id
                ON quiz_attempt_answers(attempt_id);
                """
            )

            # ------------------------------------------------
            # FLASHCARD DECKS
            # ------------------------------------------------
            # document_id is NULL for a subject-wide deck
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS flashcard_decks (
                    id SERIAL PRIMARY KEY,

                    user_id INTEGER NOT NULL
                        REFERENCES users(id)
                        ON DELETE CASCADE,

                    subject_id INTEGER NOT NULL
                        REFERENCES subjects(id)
                        ON DELETE CASCADE,

                    document_id INTEGER
                        REFERENCES documents(id)
                        ON DELETE CASCADE,

                    title TEXT NOT NULL,
                    model_used TEXT,

                    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
                );
                """
            )

            # ------------------------------------------------
            # FLASHCARDS
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS flashcards (
                    id SERIAL PRIMARY KEY,

                    deck_id INTEGER NOT NULL
                        REFERENCES flashcard_decks(id)
                        ON DELETE CASCADE,

                    order_index INTEGER NOT NULL,
                    question TEXT NOT NULL,
                    answer TEXT NOT NULL,

                    is_known BOOLEAN NOT NULL DEFAULT FALSE
                );
                """
            )

            # Spaced repetition (SM-2), added to existing installs on
            # startup. A card without a next review has never been
            # scheduled, so it is due straight away.
            cursor.execute(
                """
                ALTER TABLE flashcards
                ADD COLUMN IF NOT EXISTS ease_factor
                    DOUBLE PRECISION NOT NULL DEFAULT 2.5,
                ADD COLUMN IF NOT EXISTS interval_days
                    INTEGER NOT NULL DEFAULT 0,
                ADD COLUMN IF NOT EXISTS repetitions
                    INTEGER NOT NULL DEFAULT 0,
                ADD COLUMN IF NOT EXISTS next_review_at TIMESTAMPTZ,
                ADD COLUMN IF NOT EXISTS last_reviewed_at TIMESTAMPTZ;
                """
            )

            # ------------------------------------------------
            # FLASHCARD INDEXES
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_flashcard_decks_user_id
                ON flashcard_decks(user_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_flashcard_decks_subject_id
                ON flashcard_decks(subject_id);
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_flashcards_deck_id
                ON flashcards(deck_id);
                """
            )

            # ------------------------------------------------
            # SAVED QUESTIONS (BOOKMARKS)
            # ------------------------------------------------
            # subject_id is SET NULL (not CASCADE) so deleting a
            # subject keeps the student's bookmarks.
            # ------------------------------------------------

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS saved_questions (
                    id SERIAL PRIMARY KEY,

                    user_id INTEGER NOT NULL
                        REFERENCES users(id)
                        ON DELETE CASCADE,

                    subject_id INTEGER
                        REFERENCES subjects(id)
                        ON DELETE SET NULL,

                    source_type VARCHAR(20) NOT NULL DEFAULT 'ai_chat'
                        CHECK (source_type IN ('ai_chat', 'quiz')),

                    question TEXT NOT NULL,
                    answer TEXT NOT NULL,
                    citations JSONB,

                    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
                );
                """
            )

            # One bookmark per user + question. Hashed so long
            # questions don't blow the btree index size limit.
            cursor.execute(
                """
                CREATE UNIQUE INDEX IF NOT EXISTS
                    idx_saved_questions_user_question
                ON saved_questions(user_id, md5(question));
                """
            )

            cursor.execute(
                """
                CREATE INDEX IF NOT EXISTS idx_saved_questions_subject_id
                ON saved_questions(subject_id);
                """
            )

            # ------------------------------------------------
            # ACTIVITY LOG
            # ------------------------------------------------
            # One row per student, day and kind of studying. It
            # points at no document, quiz or card, so deleting those
            # never shortens a streak. activity_date is the student's
            # own calendar day.
            # ------------------------------------------------

            cursor.execute(
                "SELECT to_regclass('activity_log') IS NULL AS is_new;"
            )
            activity_log_is_new = cursor.fetchone()["is_new"]

            cursor.execute(
                """
                CREATE TABLE IF NOT EXISTS activity_log (
                    user_id INTEGER NOT NULL
                        REFERENCES users(id)
                        ON DELETE CASCADE,

                    activity_date DATE NOT NULL,

                    event_type VARCHAR(30) NOT NULL
                        CHECK (event_type IN (
                            'pdf_upload',
                            'quiz_attempt',
                            'flashcard_review',
                            'ai_question'
                        )),

                    event_count INTEGER NOT NULL DEFAULT 1,

                    PRIMARY KEY (user_id, activity_date, event_type)
                );
                """
            )

            # Once only: carry over the history that still exists, so
            # nobody's streak restarts with this update.
            if activity_log_is_new:
                cursor.execute(
                    """
                    INSERT INTO activity_log (
                        user_id, activity_date, event_type, event_count
                    )
                    SELECT user_id, created_at::date, 'pdf_upload', COUNT(*)
                    FROM documents
                    WHERE user_id IS NOT NULL AND created_at IS NOT NULL
                    GROUP BY user_id, created_at::date
                    UNION ALL
                    SELECT user_id, created_at::date, 'quiz_attempt', COUNT(*)
                    FROM quiz_attempts
                    WHERE user_id IS NOT NULL AND created_at IS NOT NULL
                    GROUP BY user_id, created_at::date;
                    """
                )

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# SAVE DOCUMENT + CHUNKS
# ============================================================

def save_document(
    filename,
    total_pages,
    chunks,
    embeddings,
    user_id,
    subject_id=None
):
    """
    Save a user's PDF document, chunks and embeddings.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            # ------------------------------------------------
            # Verify subject belongs to user
            # ------------------------------------------------

            if subject_id is not None:

                cursor.execute(
                    """
                    SELECT id
                    FROM subjects
                    WHERE id = %s
                    AND user_id = %s
                    LIMIT 1;
                    """,
                    (
                        subject_id,
                        user_id
                    )
                )

                subject = cursor.fetchone()

                if not subject:
                    raise ConflictError(
                        "Subject does not exist or does not belong "
                        "to this user."
                    )

            # ------------------------------------------------
            # Prevent duplicate filename FOR THIS USER
            # ------------------------------------------------

            cursor.execute(
                """
                SELECT id
                FROM documents
                WHERE filename = %s
                AND user_id = %s
                LIMIT 1;
                """,
                (
                    filename,
                    user_id
                )
            )

            existing = cursor.fetchone()

            if existing:
                raise ConflictError(
                    f"Document '{filename}' already exists "
                    f"in your account."
                )

            # ------------------------------------------------
            # Insert document
            # ------------------------------------------------

            cursor.execute(
                """
                INSERT INTO documents (
                    user_id,
                    subject_id,
                    filename,
                    total_pages
                )
                VALUES (%s, %s, %s, %s)
                RETURNING id;
                """,
                (
                    user_id,
                    subject_id,
                    filename,
                    total_pages
                )
            )

            result = cursor.fetchone()

            document_id = result["id"]

            # ------------------------------------------------
            # Insert chunks + embeddings
            # ------------------------------------------------

            for chunk, embedding in zip(
                chunks,
                embeddings
            ):

                vector = np.asarray(
                    embedding,
                    dtype=np.float32
                )

                cursor.execute(
                    """
                    INSERT INTO chunks (
                        document_id,
                        page,
                        chunk_number,
                        text,
                        embedding
                    )
                    VALUES (%s, %s, %s, %s, %s);
                    """,
                    (
                        document_id,
                        chunk["page"],
                        chunk["chunk"],
                        chunk["text"],
                        vector
                    )
                )

        connection.commit()

        return document_id

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# LOAD USER'S STORED CHUNKS
# ============================================================

def load_all_chunks(user_id):
    """
    Load only chunks belonging to the specified user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    d.filename,
                    c.page,
                    c.chunk_number,
                    c.text,
                    c.embedding

                FROM chunks c

                JOIN documents d
                    ON c.document_id = d.id

                WHERE d.user_id = %s

                ORDER BY c.id;
                """,
                (
                    user_id,
                )
            )

            rows = cursor.fetchall()

        chunks = []
        embeddings = []

        for row in rows:

            chunks.append({
                "filename": row["filename"],
                "page": row["page"],
                "chunk": row["chunk_number"],
                "text": row["text"]
            })

            embeddings.append(
                np.asarray(
                    row["embedding"],
                    dtype=np.float32
                )
            )

        return chunks, embeddings

    finally:
        connection.close()


# ============================================================
# VECTOR SEMANTIC SEARCH
# ============================================================

def search_chunks(
    query_embedding,
    user_id,
    top_k=3,
    subject_id=None,
    document_id=None
):
    """
    Search ONLY the logged-in user's documents.

    Optionally restrict search to one document, or to one
    subject. If neither is given, searches all of the user's
    documents.
    """

    connection = get_connection()

    query_vector = np.asarray(
        query_embedding,
        dtype=np.float32
    )

    try:
        with connection.cursor() as cursor:

            # ------------------------------------------------
            # Search one specific document
            # ------------------------------------------------

            if document_id is not None:

                cursor.execute(
                    """
                    SELECT
                        d.id AS document_id,
                        d.filename,
                        d.subject_id,
                        c.page,
                        c.chunk_number,
                        c.text,

                        1 - (
                            c.embedding <=> %s
                        ) AS similarity_score

                    FROM chunks c

                    JOIN documents d
                        ON c.document_id = d.id

                    WHERE d.user_id = %s
                    AND d.id = %s

                    ORDER BY c.embedding <=> %s

                    LIMIT %s;
                    """,
                    (
                        query_vector,
                        user_id,
                        document_id,
                        query_vector,
                        top_k
                    )
                )

            # ------------------------------------------------
            # Search user's specific subject
            # ------------------------------------------------

            elif subject_id is not None:

                cursor.execute(
                    """
                    SELECT
                        d.id AS document_id,
                        d.filename,
                        d.subject_id,
                        c.page,
                        c.chunk_number,
                        c.text,

                        1 - (
                            c.embedding <=> %s
                        ) AS similarity_score

                    FROM chunks c

                    JOIN documents d
                        ON c.document_id = d.id

                    WHERE d.user_id = %s
                    AND d.subject_id = %s

                    ORDER BY c.embedding <=> %s

                    LIMIT %s;
                    """,
                    (
                        query_vector,
                        user_id,
                        subject_id,
                        query_vector,
                        top_k
                    )
                )

            # ------------------------------------------------
            # Search all user's documents
            # ------------------------------------------------

            else:

                cursor.execute(
                    """
                    SELECT
                        d.id AS document_id,
                        d.filename,
                        d.subject_id,
                        c.page,
                        c.chunk_number,
                        c.text,

                        1 - (
                            c.embedding <=> %s
                        ) AS similarity_score

                    FROM chunks c

                    JOIN documents d
                        ON c.document_id = d.id

                    WHERE d.user_id = %s

                    ORDER BY c.embedding <=> %s

                    LIMIT %s;
                    """,
                    (
                        query_vector,
                        user_id,
                        query_vector,
                        top_k
                    )
                )

            rows = cursor.fetchall()

        results = []

        for row in rows:

            results.append({
                "document_id": row["document_id"],
                "filename": row["filename"],
                "subject_id": row["subject_id"],
                "page": row["page"],
                "chunk": row["chunk_number"],
                "similarity_score": round(
                    float(row["similarity_score"]),
                    4
                ),
                "text": row["text"]
            })

        return results

    finally:
        connection.close()


# ============================================================
# LIST USER'S DOCUMENTS
# ============================================================

def get_documents(user_id):
    """
    Return only documents belonging to the specified user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    d.id,
                    d.filename,
                    d.total_pages,
                    d.subject_id,
                    d.user_id,
                    d.created_at,
                    d.file_path IS NOT NULL AS has_file,

                    COUNT(c.id) AS total_chunks

                FROM documents d

                LEFT JOIN chunks c
                    ON c.document_id = d.id

                WHERE d.user_id = %s

                GROUP BY d.id

                ORDER BY d.created_at DESC;
                """,
                (
                    user_id,
                )
            )

            rows = cursor.fetchall()

        return [
            {
                "id": row["id"],
                "filename": row["filename"],
                "total_pages": row["total_pages"],
                "total_chunks": row["total_chunks"],
                "subject_id": row["subject_id"],
                "user_id": row["user_id"],
                "created_at": row["created_at"],
                "has_file": row["has_file"]
            }
            for row in rows
        ]

    finally:
        connection.close()


# ============================================================
# DELETE ONE USER DOCUMENT
# ============================================================

def delete_document(
    document_id,
    user_id
):
    """
    Delete a document only if it belongs to this user.

    Chunks are automatically removed through ON DELETE CASCADE.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                DELETE FROM documents

                WHERE id = %s
                AND user_id = %s

                RETURNING id;
                """,
                (
                    document_id,
                    user_id
                )
            )

            deleted = cursor.fetchone()

        connection.commit()

        return deleted is not None

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# CLEAR USER'S DOCUMENTS
# ============================================================

def clear_database(user_id):
    """
    Delete all documents belonging ONLY to this user.

    Does not delete documents belonging to other students.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                DELETE FROM documents
                WHERE user_id = %s;
                """,
                (
                    user_id,
                )
            )

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# CREATE USER
# ============================================================

def create_user(
    name,
    email,
    password_hash,
    is_admin=False
):
    """
    Create a new StudyPilot user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            # ------------------------------------------------
            # Check email already exists
            # ------------------------------------------------

            cursor.execute(
                """
                SELECT id
                FROM users

                WHERE LOWER(email) = LOWER(%s)

                LIMIT 1;
                """,
                (
                    email,
                )
            )

            existing_user = cursor.fetchone()

            if existing_user:
                raise ConflictError(
                    "An account with this email already exists."
                )

            # ------------------------------------------------
            # Create user
            # ------------------------------------------------

            cursor.execute(
                """
                INSERT INTO users (
                    name,
                    email,
                    password_hash,
                    is_admin
                )

                VALUES (%s, %s, %s, %s)

                RETURNING
                    id,
                    name,
                    email,
                    is_admin,
                    created_at;
                """,
                (
                    name,
                    email,
                    password_hash,
                    is_admin
                )
            )

            user = cursor.fetchone()

        connection.commit()

        return user

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# GET USER BY EMAIL
# ============================================================

def get_user_by_email(email):
    """
    Find a StudyPilot user by email address.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    name,
                    email,
                    password_hash,
                    is_admin,
                    created_at

                FROM users

                WHERE LOWER(email) = LOWER(%s)

                LIMIT 1;
                """,
                (
                    email,
                )
            )

            return cursor.fetchone()

    finally:
        connection.close()


# ============================================================
# GET USER BY ID
# ============================================================

def get_user_by_id(user_id):
    """
    Find a StudyPilot user by ID.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    name,
                    email,
                    is_admin,
                    created_at

                FROM users

                WHERE id = %s

                LIMIT 1;
                """,
                (
                    user_id,
                )
            )

            return cursor.fetchone()

    finally:
        connection.close()


# ============================================================
# SYNC ADMIN FLAG
# ============================================================

def sync_admin_flag(
    user_id,
    should_be_admin
):
    """
    Update a user's is_admin flag if it doesn't already match,
    based on the ADMIN_EMAILS allowlist checked at login/register
    time. Avoids an unnecessary write when nothing changed.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                UPDATE users

                SET is_admin = %s

                WHERE id = %s
                AND is_admin != %s

                RETURNING id;
                """,
                (
                    should_be_admin,
                    user_id,
                    should_be_admin
                )
            )

            cursor.fetchone()

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# ADMIN: PLATFORM STATS
# ============================================================

def get_admin_stats():
    """
    Return platform-wide counts for the admin dashboard.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    (SELECT COUNT(*) FROM users) AS total_users,

                    (SELECT COUNT(*) FROM users
                        WHERE created_at >= NOW() - INTERVAL '7 days'
                    ) AS new_users_last_7_days,

                    (SELECT COUNT(*) FROM subjects) AS total_subjects,
                    (SELECT COUNT(*) FROM documents) AS total_documents,
                    (SELECT COUNT(*) FROM chunks) AS total_chunks,
                    (SELECT COUNT(*) FROM summaries) AS total_summaries,
                    (SELECT COUNT(*) FROM quizzes) AS total_quizzes,
                    (SELECT COUNT(*) FROM quiz_attempts) AS total_quiz_attempts,
                    (SELECT COUNT(*) FROM flashcard_decks) AS total_flashcard_decks,
                    (SELECT COUNT(*) FROM flashcards) AS total_flashcards,
                    (SELECT COUNT(*) FROM saved_questions) AS total_saved_questions;
                """
            )

            return cursor.fetchone()

    finally:
        connection.close()


# ============================================================
# ADMIN: LIST ALL USERS
# ============================================================

def get_all_users():
    """
    Return every registered user with per-user activity counts,
    most recently registered first.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    u.id,
                    u.name,
                    u.email,
                    u.is_admin,
                    u.created_at,

                    COUNT(DISTINCT s.id) AS total_subjects,
                    COUNT(DISTINCT d.id) AS total_documents

                FROM users u

                LEFT JOIN subjects s
                    ON s.user_id = u.id

                LEFT JOIN documents d
                    ON d.user_id = u.id

                GROUP BY u.id

                ORDER BY u.created_at DESC;
                """
            )

            return cursor.fetchall()

    finally:
        connection.close()

# ============================================================
# CREATE SUBJECT
# ============================================================

def create_subject(
    user_id,
    name,
    description=None
):
    """
    Create a new subject for the logged-in user.
    """

    connection = get_connection()

    name = name.strip()

    if description is not None:
        description = description.strip()

    try:
        with connection.cursor() as cursor:

            # Prevent duplicate subject names for same user
            cursor.execute(
                """
                SELECT id
                FROM subjects

                WHERE user_id = %s
                AND LOWER(name) = LOWER(%s)

                LIMIT 1;
                """,
                (
                    user_id,
                    name
                )
            )

            existing = cursor.fetchone()

            if existing:
                raise ConflictError(
                    f"Subject '{name}' already exists "
                    "in your account."
                )

            cursor.execute(
                """
                INSERT INTO subjects (
                    user_id,
                    name,
                    description
                )

                VALUES (%s, %s, %s)

                RETURNING
                    id,
                    user_id,
                    name,
                    description,
                    created_at;
                """,
                (
                    user_id,
                    name,
                    description
                )
            )

            subject = cursor.fetchone()

        connection.commit()

        return subject

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# GET ALL USER SUBJECTS
# ============================================================

def get_subjects(user_id):
    """
    Return subjects belonging only to the logged-in user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    s.id,
                    s.user_id,
                    s.name,
                    s.description,
                    s.created_at,

                    COUNT(DISTINCT d.id) AS total_documents,

                    COUNT(c.id) AS total_chunks,

                    -- Subqueries, not joins: joining these too would
                    -- multiply the chunk count above.
                    (
                        SELECT COUNT(*) FROM quizzes q
                        WHERE q.subject_id = s.id
                    ) AS total_quizzes,

                    (
                        SELECT COUNT(*) FROM flashcard_decks f
                        WHERE f.subject_id = s.id
                    ) AS total_flashcard_decks

                FROM subjects s

                LEFT JOIN documents d
                    ON d.subject_id = s.id
                    AND d.user_id = s.user_id

                LEFT JOIN chunks c
                    ON c.document_id = d.id

                WHERE s.user_id = %s

                GROUP BY s.id

                ORDER BY s.created_at DESC;
                """,
                (
                    user_id,
                )
            )

            rows = cursor.fetchall()

        return [
            {
                "id": row["id"],
                "user_id": row["user_id"],
                "name": row["name"],
                "description": row["description"],
                "total_documents": row["total_documents"],
                "total_chunks": row["total_chunks"],
                "total_quizzes": row["total_quizzes"],
                "total_flashcard_decks": row["total_flashcard_decks"],
                "created_at": row["created_at"]
            }
            for row in rows
        ]

    finally:
        connection.close()


# ============================================================
# GET ONE USER SUBJECT
# ============================================================

def get_subject(
    subject_id,
    user_id
):
    """
    Return one subject only if it belongs to the logged-in user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    s.id,
                    s.user_id,
                    s.name,
                    s.description,
                    s.created_at,

                    COUNT(DISTINCT d.id) AS total_documents,

                    COUNT(c.id) AS total_chunks

                FROM subjects s

                LEFT JOIN documents d
                    ON d.subject_id = s.id
                    AND d.user_id = s.user_id

                LEFT JOIN chunks c
                    ON c.document_id = d.id

                WHERE s.id = %s
                AND s.user_id = %s

                GROUP BY s.id

                LIMIT 1;
                """,
                (
                    subject_id,
                    user_id
                )
            )

            return cursor.fetchone()

    finally:
        connection.close()


# ============================================================
# UPDATE USER SUBJECT
# ============================================================

def update_subject(
    subject_id,
    user_id,
    name,
    description=None
):
    """
    Rename a subject and/or change its description, only if it
    belongs to the logged-in user. Returns None if it doesn't.
    """

    connection = get_connection()

    name = name.strip()

    if description is not None:
        description = description.strip() or None

    try:
        with connection.cursor() as cursor:

            # Same duplicate rule as create_subject, ignoring itself
            cursor.execute(
                """
                SELECT id
                FROM subjects

                WHERE user_id = %s
                AND LOWER(name) = LOWER(%s)
                AND id <> %s

                LIMIT 1;
                """,
                (
                    user_id,
                    name,
                    subject_id
                )
            )

            if cursor.fetchone():
                raise ConflictError(
                    f"Subject '{name}' already exists "
                    "in your account."
                )

            cursor.execute(
                """
                UPDATE subjects

                SET
                    name = %s,
                    description = %s

                WHERE id = %s
                AND user_id = %s

                RETURNING
                    id,
                    user_id,
                    name,
                    description,
                    created_at;
                """,
                (
                    name,
                    description,
                    subject_id,
                    user_id
                )
            )

            subject = cursor.fetchone()

        connection.commit()

        return subject

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# DELETE USER SUBJECT
# ============================================================

def delete_subject(
    subject_id,
    user_id
):
    """
    Delete a subject only if it belongs to the logged-in user.

    Documents under the subject will also be deleted because
    documents.subject_id uses ON DELETE CASCADE.

    Their chunks are then deleted through the document
    ON DELETE CASCADE relationship.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                DELETE FROM subjects

                WHERE id = %s
                AND user_id = %s

                RETURNING id;
                """,
                (
                    subject_id,
                    user_id
                )
            )

            deleted = cursor.fetchone()

        connection.commit()

        return deleted is not None

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# GET ONE USER DOCUMENT
# ============================================================

def get_document(
    document_id,
    user_id
):
    """
    Return one document only if it belongs to the logged-in user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    user_id,
                    subject_id,
                    filename,
                    total_pages,
                    file_path,
                    created_at

                FROM documents

                WHERE id = %s
                AND user_id = %s

                LIMIT 1;
                """,
                (
                    document_id,
                    user_id
                )
            )

            return cursor.fetchone()

    finally:
        connection.close()


# ============================================================
# MOVE A DOCUMENT TO ANOTHER SUBJECT
# ============================================================

def move_document(
    document_id,
    user_id,
    subject_id
):
    """
    Put a document in another of the user's subjects, or in none.
    Returns None if the document or the subject isn't theirs.
    Quizzes, decks and summaries already made from it stay where
    they are.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                UPDATE documents

                SET subject_id = %s

                WHERE id = %s
                AND user_id = %s
                AND (
                    %s::integer IS NULL
                    OR EXISTS (
                        SELECT 1
                        FROM subjects
                        WHERE id = %s
                        AND user_id = %s
                    )
                )

                RETURNING
                    id,
                    filename,
                    subject_id;
                """,
                (
                    subject_id,
                    document_id,
                    user_id,
                    subject_id,
                    subject_id,
                    user_id
                )
            )

            document = cursor.fetchone()

        connection.commit()

        return document

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# GET ORDERED CHUNKS FOR ONE DOCUMENT
# ============================================================

def get_document_chunks(
    document_id,
    user_id
):
    """
    Return every chunk of one user-owned document, in reading
    order (by page, then chunk number). Used for summarization,
    which needs full document coverage rather than a semantic
    top-k search.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    d.filename,
                    c.page,
                    c.chunk_number,
                    c.text

                FROM chunks c

                JOIN documents d
                    ON c.document_id = d.id

                WHERE d.id = %s
                AND d.user_id = %s

                ORDER BY c.page, c.chunk_number;
                """,
                (
                    document_id,
                    user_id
                )
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# GET ORDERED CHUNKS FOR AN ENTIRE SUBJECT
# ============================================================

def get_subject_chunks(
    subject_id,
    user_id
):
    """
    Return every chunk across all documents in one user-owned
    subject, ordered by document then reading order. Used for
    subject-wide summarization.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    d.filename,
                    c.page,
                    c.chunk_number,
                    c.text

                FROM chunks c

                JOIN documents d
                    ON c.document_id = d.id

                WHERE d.subject_id = %s
                AND d.user_id = %s

                ORDER BY d.id, c.page, c.chunk_number;
                """,
                (
                    subject_id,
                    user_id
                )
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# SAVE SUMMARY
# ============================================================

def save_summary(
    user_id,
    subject_id,
    document_id,
    summary_type,
    content,
    model_used
):
    """
    Persist a generated AI summary so it can be re-read later
    without calling the LLM again.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                INSERT INTO summaries (
                    user_id,
                    subject_id,
                    document_id,
                    summary_type,
                    content,
                    model_used
                )

                VALUES (%s, %s, %s, %s, %s, %s)

                RETURNING
                    id,
                    user_id,
                    subject_id,
                    document_id,
                    summary_type,
                    content,
                    model_used,
                    created_at;
                """,
                (
                    user_id,
                    subject_id,
                    document_id,
                    summary_type,
                    content,
                    model_used
                )
            )

            summary = cursor.fetchone()

        connection.commit()

        return summary

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# LIST SUMMARIES
# ============================================================

def get_summaries(
    user_id,
    subject_id=None,
    document_id=None
):
    """
    Return the logged-in user's saved summaries, optionally
    filtered by subject and/or document.
    """

    connection = get_connection()

    query = """
        SELECT
            id,
            user_id,
            subject_id,
            document_id,
            summary_type,
            content,
            model_used,
            created_at

        FROM summaries

        WHERE user_id = %s
    """

    params = [user_id]

    if subject_id is not None:
        query += " AND subject_id = %s"
        params.append(subject_id)

    if document_id is not None:
        query += " AND document_id = %s"
        params.append(document_id)

    query += " ORDER BY created_at DESC;"

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                query,
                tuple(params)
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# GET ONE SUMMARY
# ============================================================

def get_summary(
    summary_id,
    user_id
):
    """
    Return one summary only if it belongs to the logged-in user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    user_id,
                    subject_id,
                    document_id,
                    summary_type,
                    content,
                    model_used,
                    created_at

                FROM summaries

                WHERE id = %s
                AND user_id = %s

                LIMIT 1;
                """,
                (
                    summary_id,
                    user_id
                )
            )

            return cursor.fetchone()

    finally:
        connection.close()


# ============================================================
# DELETE SUMMARY
# ============================================================

def delete_summary(
    summary_id,
    user_id
):
    """
    Delete a summary only if it belongs to the logged-in user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                DELETE FROM summaries

                WHERE id = %s
                AND user_id = %s

                RETURNING id;
                """,
                (
                    summary_id,
                    user_id
                )
            )

            deleted = cursor.fetchone()

        connection.commit()

        return deleted is not None

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# CREATE QUIZ + QUESTIONS
# ============================================================

def create_quiz(
    user_id,
    subject_id,
    document_id,
    title,
    model_used,
    questions,
    is_exam=False,
    time_limit_minutes=None
):
    """
    Save a generated quiz and all of its questions in one
    transaction. `questions` is a list of dicts with keys:
    type, topic, question, options (list or None),
    correct_answer, explanation.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                INSERT INTO quizzes (
                    user_id,
                    subject_id,
                    document_id,
                    title,
                    model_used,
                    is_exam,
                    time_limit_minutes
                )

                VALUES (%s, %s, %s, %s, %s, %s, %s)

                RETURNING
                    id,
                    user_id,
                    subject_id,
                    document_id,
                    title,
                    model_used,
                    is_exam,
                    time_limit_minutes,
                    started_at,
                    expires_at,
                    created_at;
                """,
                (
                    user_id,
                    subject_id,
                    document_id,
                    title,
                    model_used,
                    is_exam,
                    time_limit_minutes
                )
            )

            quiz = cursor.fetchone()

            question_rows = []

            for index, question in enumerate(questions, start=1):

                options = question.get("options")

                cursor.execute(
                    """
                    INSERT INTO quiz_questions (
                        quiz_id,
                        order_index,
                        question_type,
                        question_text,
                        topic,
                        options,
                        correct_answer,
                        explanation
                    )

                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)

                    RETURNING
                        id,
                        quiz_id,
                        order_index,
                        question_type,
                        question_text,
                        topic,
                        options,
                        correct_answer,
                        explanation;
                    """,
                    (
                        quiz["id"],
                        index,
                        question["type"],
                        question["question"],
                        question.get("topic"),
                        Json(options) if options is not None else None,
                        question["correct_answer"],
                        question.get("explanation")
                    )
                )

                question_rows.append(cursor.fetchone())

        connection.commit()

        quiz["questions"] = question_rows

        return quiz

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# GET ONE QUIZ
# ============================================================

def get_quiz(
    quiz_id,
    user_id
):
    """
    Return one quiz only if it belongs to the logged-in user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    user_id,
                    subject_id,
                    document_id,
                    title,
                    model_used,
                    is_exam,
                    time_limit_minutes,
                    started_at,
                    expires_at,
                    created_at

                FROM quizzes

                WHERE id = %s
                AND user_id = %s

                LIMIT 1;
                """,
                (
                    quiz_id,
                    user_id
                )
            )

            return cursor.fetchone()

    finally:
        connection.close()


# ============================================================
# GET ORDERED QUESTIONS FOR ONE QUIZ
# ============================================================

def get_quiz_questions(
    quiz_id
):
    """
    Return every question for a quiz, in order.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    quiz_id,
                    order_index,
                    question_type,
                    question_text,
                    topic,
                    options,
                    correct_answer,
                    explanation

                FROM quiz_questions

                WHERE quiz_id = %s

                ORDER BY order_index;
                """,
                (
                    quiz_id,
                )
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# START A TIMED EXAM
# ============================================================

def start_quiz(
    quiz_id,
    user_id,
    now
):
    """
    Start the clock on a timed exam and return the quiz. An exam that
    is already running keeps its time; one that ran out starts again.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                UPDATE quizzes
                SET
                    started_at = %s,
                    expires_at = %s
                        + make_interval(mins => time_limit_minutes)
                WHERE id = %s
                AND user_id = %s
                AND time_limit_minutes IS NOT NULL
                AND (expires_at IS NULL OR expires_at <= %s);
                """,
                (
                    now,
                    now,
                    quiz_id,
                    user_id,
                    now
                )
            )

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()

    return get_quiz(quiz_id, user_id)


# ============================================================
# LIST QUIZZES
# ============================================================

def get_quizzes(
    user_id,
    subject_id=None,
    document_id=None
):
    """
    Return the logged-in user's quizzes, optionally filtered by
    subject and/or document, including question counts and the
    user's best score so far on each quiz.
    """

    connection = get_connection()

    query = """
        SELECT
            q.id,
            q.user_id,
            q.subject_id,
            q.document_id,
            q.title,
            q.model_used,
            q.is_exam,
            q.time_limit_minutes,
            q.created_at,

            COUNT(DISTINCT qq.id) AS total_questions,
            COUNT(DISTINCT qa.id) AS total_attempts,
            MAX(qa.score_percent) AS best_score_percent

        FROM quizzes q

        LEFT JOIN quiz_questions qq
            ON qq.quiz_id = q.id

        LEFT JOIN quiz_attempts qa
            ON qa.quiz_id = q.id
            AND qa.user_id = q.user_id

        WHERE q.user_id = %s
    """

    params = [user_id]

    if subject_id is not None:
        query += " AND q.subject_id = %s"
        params.append(subject_id)

    if document_id is not None:
        query += " AND q.document_id = %s"
        params.append(document_id)

    query += " GROUP BY q.id ORDER BY q.created_at DESC;"

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                query,
                tuple(params)
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# DELETE QUIZ
# ============================================================

def delete_quiz(
    quiz_id,
    user_id
):
    """
    Delete a quiz only if it belongs to the logged-in user.

    Questions and attempts are removed automatically through
    ON DELETE CASCADE.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                DELETE FROM quizzes

                WHERE id = %s
                AND user_id = %s

                RETURNING id;
                """,
                (
                    quiz_id,
                    user_id
                )
            )

            deleted = cursor.fetchone()

        connection.commit()

        return deleted is not None

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# SAVE QUIZ ATTEMPT + ANSWERS
# ============================================================

def save_quiz_attempt(
    quiz_id,
    user_id,
    total_questions,
    graded_questions,
    correct_count,
    score_percent,
    answer_rows,
    late_after=None
):
    """
    Save a graded quiz attempt and each individual answer.
    `answer_rows` is a list of dicts with keys: question_id,
    user_answer, is_correct.

    Pass `late_after` for a timed exam: an exam that expired before
    that moment is marked late. Handing in ends the exam, so this
    returns None if it isn't running (say, a second tab).
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            submitted_late = False

            if late_after is not None:

                # Locked, so an exam can only be handed in once
                cursor.execute(
                    """
                    SELECT expires_at
                    FROM quizzes
                    WHERE id = %s
                    AND expires_at IS NOT NULL
                    FOR UPDATE;
                    """,
                    (
                        quiz_id,
                    )
                )

                running = cursor.fetchone()

                if not running:
                    return None

                submitted_late = running["expires_at"] < late_after

                cursor.execute(
                    """
                    UPDATE quizzes
                    SET started_at = NULL, expires_at = NULL
                    WHERE id = %s;
                    """,
                    (
                        quiz_id,
                    )
                )

            cursor.execute(
                """
                INSERT INTO quiz_attempts (
                    quiz_id,
                    user_id,
                    total_questions,
                    graded_questions,
                    correct_count,
                    score_percent,
                    submitted_late
                )

                VALUES (%s, %s, %s, %s, %s, %s, %s)

                RETURNING
                    id,
                    quiz_id,
                    user_id,
                    total_questions,
                    graded_questions,
                    correct_count,
                    score_percent,
                    submitted_late,
                    created_at;
                """,
                (
                    quiz_id,
                    user_id,
                    total_questions,
                    graded_questions,
                    correct_count,
                    score_percent,
                    submitted_late
                )
            )

            attempt = cursor.fetchone()

            for row in answer_rows:

                cursor.execute(
                    """
                    INSERT INTO quiz_attempt_answers (
                        attempt_id,
                        question_id,
                        user_answer,
                        is_correct
                    )

                    VALUES (%s, %s, %s, %s);
                    """,
                    (
                        attempt["id"],
                        row["question_id"],
                        row["user_answer"],
                        row["is_correct"]
                    )
                )

        connection.commit()

        return attempt

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# SELF-MARK A WRITTEN ANSWER
# ============================================================

def mark_written_answer(
    attempt_id,
    quiz_id,
    user_id,
    question_id,
    is_correct
):
    """
    Record whether the student got a written question right, by their
    own judgement (None takes the mark back), and work the attempt's
    score out again. Returns the attempt, or None if there is no such
    written answer.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            # Locked, so two marks at once both end up in the score
            cursor.execute(
                """
                SELECT id
                FROM quiz_attempts
                WHERE id = %s
                AND quiz_id = %s
                AND user_id = %s
                FOR UPDATE;
                """,
                (
                    attempt_id,
                    quiz_id,
                    user_id
                )
            )

            if not cursor.fetchone():
                return None

            cursor.execute(
                """
                UPDATE quiz_attempt_answers qaa
                SET is_correct = %s
                FROM quiz_questions qq
                WHERE qaa.attempt_id = %s
                AND qaa.question_id = %s
                AND qq.id = qaa.question_id
                AND qq.question_type <> 'mcq'
                RETURNING qaa.id;
                """,
                (
                    is_correct,
                    attempt_id,
                    question_id
                )
            )

            if not cursor.fetchone():
                return None

            cursor.execute(
                """
                UPDATE quiz_attempts
                SET
                    graded_questions = marks.graded,
                    correct_count = marks.correct,
                    score_percent = ROUND(
                        100.0 * marks.correct / NULLIF(marks.graded, 0),
                        2
                    )
                FROM (
                    SELECT
                        COUNT(is_correct) AS graded,
                        COUNT(*) FILTER (WHERE is_correct) AS correct
                    FROM quiz_attempt_answers
                    WHERE attempt_id = %s
                ) marks
                WHERE id = %s
                RETURNING
                    id,
                    quiz_id,
                    total_questions,
                    graded_questions,
                    correct_count,
                    score_percent,
                    submitted_late,
                    created_at;
                """,
                (
                    attempt_id,
                    attempt_id
                )
            )

            attempt = cursor.fetchone()

        connection.commit()

        return attempt

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# LIST ATTEMPTS FOR ONE QUIZ
# ============================================================

def get_quiz_attempts(
    quiz_id,
    user_id
):
    """
    Return the logged-in user's attempt history for one quiz,
    most recent first.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    quiz_id,
                    user_id,
                    total_questions,
                    graded_questions,
                    correct_count,
                    score_percent,
                    created_at

                FROM quiz_attempts

                WHERE quiz_id = %s
                AND user_id = %s

                ORDER BY created_at DESC;
                """,
                (
                    quiz_id,
                    user_id
                )
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# CREATE FLASHCARD DECK + CARDS
# ============================================================

def create_flashcard_deck(
    user_id,
    subject_id,
    document_id,
    title,
    model_used,
    cards
):
    """
    Save a generated flashcard deck and all of its cards in one
    transaction. `cards` is a list of dicts with keys: question,
    answer.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                INSERT INTO flashcard_decks (
                    user_id,
                    subject_id,
                    document_id,
                    title,
                    model_used
                )

                VALUES (%s, %s, %s, %s, %s)

                RETURNING
                    id,
                    user_id,
                    subject_id,
                    document_id,
                    title,
                    model_used,
                    created_at;
                """,
                (
                    user_id,
                    subject_id,
                    document_id,
                    title,
                    model_used
                )
            )

            deck = cursor.fetchone()

            card_rows = []

            for index, card in enumerate(cards, start=1):

                cursor.execute(
                    """
                    INSERT INTO flashcards (
                        deck_id,
                        order_index,
                        question,
                        answer
                    )

                    VALUES (%s, %s, %s, %s)

                    RETURNING
                        id,
                        deck_id,
                        order_index,
                        question,
                        answer,
                        is_known,
                        ease_factor,
                        interval_days,
                        repetitions,
                        next_review_at,
                        TRUE AS is_due;
                    """,
                    (
                        deck["id"],
                        index,
                        card["question"],
                        card["answer"]
                    )
                )

                card_rows.append(cursor.fetchone())

        connection.commit()

        deck["cards"] = card_rows

        return deck

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# GET ONE FLASHCARD DECK
# ============================================================

def get_flashcard_deck(
    deck_id,
    user_id
):
    """
    Return one flashcard deck only if it belongs to the
    logged-in user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    user_id,
                    subject_id,
                    document_id,
                    title,
                    model_used,
                    created_at

                FROM flashcard_decks

                WHERE id = %s
                AND user_id = %s

                LIMIT 1;
                """,
                (
                    deck_id,
                    user_id
                )
            )

            return cursor.fetchone()

    finally:
        connection.close()


# ============================================================
# GET ORDERED CARDS FOR ONE DECK
# ============================================================

def get_flashcards(
    deck_id,
    day_end
):
    """
    Return every card in a deck, in order. `day_end` is when the
    student's day ends: cards scheduled before it are due.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    deck_id,
                    order_index,
                    question,
                    answer,
                    is_known,
                    ease_factor,
                    interval_days,
                    repetitions,
                    next_review_at,
                    (
                        next_review_at IS NULL
                        OR next_review_at < %s
                    ) AS is_due

                FROM flashcards

                WHERE deck_id = %s

                ORDER BY order_index;
                """,
                (
                    day_end,
                    deck_id
                )
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# LIST FLASHCARD DECKS
# ============================================================

def get_flashcard_decks(
    user_id,
    day_end,
    subject_id=None,
    document_id=None
):
    """
    Return the logged-in user's flashcard decks, optionally
    filtered by subject and/or document, including card counts
    and how many cards are known and due before `day_end`.
    """

    connection = get_connection()

    query = """
        SELECT
            d.id,
            d.user_id,
            d.subject_id,
            d.document_id,
            d.title,
            d.model_used,
            d.created_at,

            COUNT(f.id) AS total_cards,
            COUNT(f.id) FILTER (WHERE f.is_known) AS known_cards,
            COUNT(f.id) FILTER (
                WHERE f.next_review_at IS NULL
                OR f.next_review_at < %s
            ) AS due_cards,
            MIN(f.next_review_at) AS next_review_at

        FROM flashcard_decks d

        LEFT JOIN flashcards f
            ON f.deck_id = d.id

        WHERE d.user_id = %s
    """

    params = [day_end, user_id]

    if subject_id is not None:
        query += " AND d.subject_id = %s"
        params.append(subject_id)

    if document_id is not None:
        query += " AND d.document_id = %s"
        params.append(document_id)

    query += " GROUP BY d.id ORDER BY d.created_at DESC;"

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                query,
                tuple(params)
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# DELETE FLASHCARD DECK
# ============================================================

def delete_flashcard_deck(
    deck_id,
    user_id
):
    """
    Delete a flashcard deck only if it belongs to the logged-in
    user. Cards are removed automatically through ON DELETE
    CASCADE.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                DELETE FROM flashcard_decks

                WHERE id = %s
                AND user_id = %s

                RETURNING id;
                """,
                (
                    deck_id,
                    user_id
                )
            )

            deleted = cursor.fetchone()

        connection.commit()

        return deleted is not None

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# REVIEW A FLASHCARD
# ============================================================

def review_flashcard(
    card_id,
    deck_id,
    user_id,
    is_known,
    now,
    timezone
):
    """
    Mark one card as known/unknown and schedule its next review with
    SM-2, only if the card's deck belongs to the logged-in user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            # Locked, so two quick reviews can't both start from the
            # same schedule
            cursor.execute(
                """
                SELECT
                    f.ease_factor,
                    f.interval_days,
                    f.repetitions,
                    f.next_review_at
                FROM flashcards f
                JOIN flashcard_decks d
                    ON d.id = f.deck_id
                WHERE f.id = %s
                AND f.deck_id = %s
                AND d.user_id = %s
                FOR UPDATE OF f;
                """,
                (
                    card_id,
                    deck_id,
                    user_id
                )
            )

            card = cursor.fetchone()

            if not card:
                return None

            schedule = schedule_review(card, is_known, now, timezone)

            # A reviewed card is always scheduled for a later day
            cursor.execute(
                """
                UPDATE flashcards
                SET
                    is_known = %s,
                    ease_factor = %s,
                    interval_days = %s,
                    repetitions = %s,
                    next_review_at = %s,
                    last_reviewed_at = %s
                WHERE id = %s
                RETURNING
                    id,
                    deck_id,
                    order_index,
                    question,
                    answer,
                    is_known,
                    ease_factor,
                    interval_days,
                    repetitions,
                    next_review_at,
                    FALSE AS is_due;
                """,
                (
                    is_known,
                    schedule["ease_factor"],
                    schedule["interval_days"],
                    schedule["repetitions"],
                    schedule["next_review_at"],
                    now,
                    card_id
                )
            )

            card = cursor.fetchone()

        connection.commit()

        return card

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# ACTIVITY LOG
# ============================================================

def record_activity(
    user_id,
    activity_date,
    event_type
):
    """
    Count one study event on the student's calendar day.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO activity_log (
                    user_id,
                    activity_date,
                    event_type
                )
                VALUES (%s, %s, %s)
                ON CONFLICT (user_id, activity_date, event_type)
                DO UPDATE SET
                    event_count = activity_log.event_count + 1;
                """,
                (
                    user_id,
                    activity_date,
                    event_type
                )
            )

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


def get_activity(
    user_id
):
    """
    Return all of the logged-in user's study activity, one row per
    day and event type, oldest first.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    activity_date,
                    event_type,
                    event_count
                FROM activity_log
                WHERE user_id = %s
                ORDER BY activity_date;
                """,
                (
                    user_id,
                )
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# PROGRESS: OVERVIEW COUNTS
# ============================================================

def get_progress_overview(
    user_id,
    day_end
):
    """
    Return the logged-in user's overall study stats for the
    progress dashboard.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    (SELECT COUNT(*) FROM quizzes
                        WHERE user_id = %s
                    ) AS total_quizzes,

                    (SELECT COUNT(*) FROM quizzes
                        WHERE user_id = %s AND is_exam
                    ) AS total_exams,

                    (SELECT COUNT(*) FROM quiz_attempts
                        WHERE user_id = %s
                    ) AS total_quiz_attempts,

                    (SELECT ROUND(AVG(score_percent), 2)
                        FROM quiz_attempts
                        WHERE user_id = %s
                        AND score_percent IS NOT NULL
                    ) AS average_score_percent,

                    (SELECT COUNT(*) FROM flashcard_decks
                        WHERE user_id = %s
                    ) AS total_flashcard_decks,

                    (SELECT COUNT(*) FROM flashcards f
                        JOIN flashcard_decks d ON d.id = f.deck_id
                        WHERE d.user_id = %s
                    ) AS total_flashcards,

                    (SELECT COUNT(*) FROM flashcards f
                        JOIN flashcard_decks d ON d.id = f.deck_id
                        WHERE d.user_id = %s AND f.is_known
                    ) AS total_known_flashcards,

                    (SELECT COUNT(*) FROM flashcards f
                        JOIN flashcard_decks d ON d.id = f.deck_id
                        WHERE d.user_id = %s
                        AND (
                            f.next_review_at IS NULL
                            OR f.next_review_at < %s
                        )
                    ) AS total_due_flashcards;
                """,
                (
                    user_id,
                    user_id,
                    user_id,
                    user_id,
                    user_id,
                    user_id,
                    user_id,
                    user_id,
                    day_end
                )
            )

            return cursor.fetchone()

    finally:
        connection.close()


# ============================================================
# PROGRESS: RECENT QUIZ ATTEMPTS
# ============================================================

def get_recent_quiz_attempts(
    user_id,
    limit=10
):
    """
    Return the logged-in user's most recent quiz attempts across
    every subject, most recent first.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    qa.id,
                    qa.quiz_id,
                    qa.total_questions,
                    qa.graded_questions,
                    qa.correct_count,
                    qa.score_percent,
                    qa.created_at,

                    q.title AS quiz_title,
                    q.is_exam,
                    q.subject_id,

                    s.name AS subject_name

                FROM quiz_attempts qa

                JOIN quizzes q
                    ON q.id = qa.quiz_id

                JOIN subjects s
                    ON s.id = q.subject_id

                WHERE qa.user_id = %s

                ORDER BY qa.created_at DESC

                LIMIT %s;
                """,
                (
                    user_id,
                    limit
                )
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# PROGRESS: PER-SUBJECT SCORE BREAKDOWN
# ============================================================

def get_subject_score_breakdown(
    user_id
):
    """
    Return the logged-in user's average quiz score per subject,
    weakest subject first.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    s.id AS subject_id,
                    s.name AS subject_name,

                    COUNT(qa.id) AS quizzes_taken,
                    ROUND(AVG(qa.score_percent), 2) AS average_score_percent

                FROM subjects s

                JOIN quizzes q
                    ON q.subject_id = s.id

                JOIN quiz_attempts qa
                    ON qa.quiz_id = q.id
                    AND qa.user_id = s.user_id
                    AND qa.score_percent IS NOT NULL

                WHERE s.user_id = %s

                GROUP BY s.id

                ORDER BY average_score_percent ASC;
                """,
                (
                    user_id,
                )
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# PROGRESS: WEAK TOPICS
# ============================================================

def get_weak_topics(
    user_id,
    subject_id=None,
    limit=5
):
    """
    Return the topics the logged-in user has the lowest MCQ
    accuracy on, based on graded quiz attempt answers. Written
    (ungraded) answers are excluded since they have no
    is_correct value.

    Topics are grouped per subject, so each row says which
    subject's material to practise it from.
    """

    connection = get_connection()

    query = """
        SELECT
            qq.topic,
            qz.subject_id,
            s.name AS subject_name,

            COUNT(*) AS total_answered,
            COUNT(*) FILTER (WHERE qaa.is_correct) AS total_correct,

            ROUND(
                100.0 * COUNT(*) FILTER (WHERE qaa.is_correct)
                / COUNT(*),
                2
            ) AS accuracy_percent

        FROM quiz_attempt_answers qaa

        JOIN quiz_attempts qa
            ON qa.id = qaa.attempt_id

        JOIN quiz_questions qq
            ON qq.id = qaa.question_id

        JOIN quizzes qz
            ON qz.id = qa.quiz_id

        JOIN subjects s
            ON s.id = qz.subject_id

        WHERE qa.user_id = %s
        AND qaa.is_correct IS NOT NULL
        AND qq.topic IS NOT NULL
    """

    params = [user_id]

    if subject_id is not None:
        query += " AND qz.subject_id = %s"
        params.append(subject_id)

    query += """
        GROUP BY qq.topic, qz.subject_id, s.name
        ORDER BY accuracy_percent ASC, total_answered DESC
        LIMIT %s;
    """

    params.append(limit)

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                query,
                tuple(params)
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# GET USER'S PASSWORD HASH (FOR RE-AUTH BEFORE DELETION)
# ============================================================

def get_user_password_hash(
    user_id
):
    """
    Return the password hash for one user, used to re-verify
    identity before allowing self-account deletion.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT password_hash

                FROM users

                WHERE id = %s

                LIMIT 1;
                """,
                (
                    user_id,
                )
            )

            row = cursor.fetchone()

            return row["password_hash"] if row else None

    finally:
        connection.close()


# ============================================================
# CHANGE A USER'S NAME OR PASSWORD
# ============================================================

def update_user_name(
    user_id,
    name
):
    """
    Rename a user. Returns None if they no longer exist.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                UPDATE users

                SET name = %s

                WHERE id = %s

                RETURNING
                    id,
                    name,
                    email,
                    is_admin,
                    created_at;
                """,
                (
                    name,
                    user_id
                )
            )

            user = cursor.fetchone()

        connection.commit()

        return user

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


def update_user_password(
    user_id,
    password_hash
):
    """
    Replace a user's password hash.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                UPDATE users

                SET password_hash = %s

                WHERE id = %s;
                """,
                (
                    password_hash,
                    user_id
                )
            )

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# DELETE USER ACCOUNT
# ============================================================

def delete_user(
    user_id
):
    """
    Permanently delete a user account. All of their subjects,
    documents, summaries, quizzes, flashcards and saved questions
    are removed automatically through ON DELETE CASCADE.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                DELETE FROM users

                WHERE id = %s

                RETURNING id;
                """,
                (
                    user_id,
                )
            )

            deleted = cursor.fetchone()

        connection.commit()

        return deleted is not None

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()

# ============================================================
# SAVE A QUESTION (BOOKMARK)
# ============================================================

def save_question(
    user_id,
    subject_id,
    source_type,
    question,
    answer,
    citations=None
):
    """
    Bookmark a question/answer for the logged-in user.

    Saving the same question again doesn't create a duplicate -
    it refreshes the existing bookmark's answer, citations and
    subject instead. Returns (saved_question, created).
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                INSERT INTO saved_questions (
                    user_id,
                    subject_id,
                    source_type,
                    question,
                    answer,
                    citations
                )

                VALUES (%s, %s, %s, %s, %s, %s)

                ON CONFLICT (user_id, md5(question))
                DO UPDATE SET
                    subject_id = EXCLUDED.subject_id,
                    source_type = EXCLUDED.source_type,
                    answer = EXCLUDED.answer,
                    citations = EXCLUDED.citations

                RETURNING
                    id,
                    (xmax = 0) AS created;
                """,
                (
                    user_id,
                    subject_id,
                    source_type,
                    question,
                    answer,
                    Json(citations) if citations is not None else None
                )
            )

            row = cursor.fetchone()

            cursor.execute(
                """
                SELECT
                    sq.id,
                    sq.user_id,
                    sq.subject_id,
                    s.name AS subject_name,
                    sq.source_type,
                    sq.question,
                    sq.answer,
                    sq.citations,
                    sq.created_at

                FROM saved_questions sq

                LEFT JOIN subjects s
                    ON s.id = sq.subject_id

                WHERE sq.id = %s;
                """,
                (
                    row["id"],
                )
            )

            saved_question = cursor.fetchone()

        connection.commit()

        return saved_question, row["created"]

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# LIST SAVED QUESTIONS
# ============================================================

def get_saved_questions(
    user_id,
    subject_id=None
):
    """
    Return the logged-in user's bookmarks, newest first,
    optionally filtered by subject.
    """

    connection = get_connection()

    query = """
        SELECT
            sq.id,
            sq.user_id,
            sq.subject_id,
            s.name AS subject_name,
            sq.source_type,
            sq.question,
            sq.answer,
            sq.citations,
            sq.created_at

        FROM saved_questions sq

        LEFT JOIN subjects s
            ON s.id = sq.subject_id

        WHERE sq.user_id = %s
    """

    params = [user_id]

    if subject_id is not None:
        query += " AND sq.subject_id = %s"
        params.append(subject_id)

    query += " ORDER BY sq.created_at DESC, sq.id DESC;"

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                query,
                tuple(params)
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# DELETE SAVED QUESTION
# ============================================================

def delete_saved_question(
    item_id,
    user_id
):
    """
    Delete a bookmark only if it belongs to the logged-in user.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                DELETE FROM saved_questions

                WHERE id = %s
                AND user_id = %s

                RETURNING id;
                """,
                (
                    item_id,
                    user_id
                )
            )

            deleted = cursor.fetchone()

        connection.commit()

        return deleted is not None

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# SET DOCUMENT FILE PATH
# ============================================================

def set_document_file_path(
    document_id,
    user_id,
    file_path
):
    """
    Record where a document's original PDF is stored on disk.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                UPDATE documents

                SET file_path = %s

                WHERE id = %s
                AND user_id = %s;
                """,
                (
                    file_path,
                    document_id,
                    user_id
                )
            )

        connection.commit()

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


# ============================================================
# GET ONE PAGE'S CHUNKS
# ============================================================

def get_document_page_chunks(
    document_id,
    user_id,
    page
):
    """
    Return the chunks of one page of a user-owned document, in
    order. Used to preview a cited page when the original PDF
    isn't stored.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    c.chunk_number,
                    c.text

                FROM chunks c

                JOIN documents d
                    ON c.document_id = d.id

                WHERE d.id = %s
                AND d.user_id = %s
                AND c.page = %s

                ORDER BY c.chunk_number;
                """,
                (
                    document_id,
                    user_id,
                    page
                )
            )

            return cursor.fetchall()

    finally:
        connection.close()


# ============================================================
# LIST A SUBJECT'S DOCUMENT IDS
# ============================================================

def get_subject_document_ids(
    subject_id,
    user_id
):
    """
    Ids of a user's documents in one subject - needed to remove
    their stored PDFs before the subject (and, by cascade, the
    documents) is deleted.
    """

    connection = get_connection()

    try:
        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT id

                FROM documents

                WHERE subject_id = %s
                AND user_id = %s;
                """,
                (
                    subject_id,
                    user_id
                )
            )

            return [row["id"] for row in cursor.fetchall()]

    finally:
        connection.close()
