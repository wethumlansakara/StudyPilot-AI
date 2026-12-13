"""
On-disk storage for uploaded PDFs, so citations can open the
original file at the cited page.

Files live at  uploads/<user_id>/<document_id>.pdf  - built only
from integer ids, never from the uploaded filename, so a crafted
filename can't write outside the uploads folder.
"""

import shutil

from pathlib import Path


UPLOAD_DIR = Path(__file__).resolve().parent / "uploads"


# ============================================================
# PATHS
# ============================================================

def relative_document_path(
    user_id: int,
    document_id: int
) -> str:
    """
    Path stored on the document record, relative to UPLOAD_DIR.
    """

    return f"{int(user_id)}/{int(document_id)}.pdf"


def resolve_stored_path(
    relative_path: str | None
) -> Path | None:
    """
    Turn a stored relative path into an absolute one, or None if
    it is missing, escapes UPLOAD_DIR, or the file is gone.
    """

    if not relative_path:
        return None

    base = UPLOAD_DIR.resolve()
    path = (base / relative_path).resolve()

    if base not in path.parents or not path.is_file():
        return None

    return path


# ============================================================
# SAVE / DELETE
# ============================================================

def save_document_file(
    user_id: int,
    document_id: int,
    pdf_bytes: bytes
) -> str:
    """
    Write an uploaded PDF to disk and return its relative path.
    """

    relative_path = relative_document_path(user_id, document_id)
    path = UPLOAD_DIR / relative_path

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(pdf_bytes)

    return relative_path


def delete_document_file(
    user_id: int,
    document_id: int
) -> None:
    """
    Remove one document's PDF, if it was ever stored.
    """

    path = UPLOAD_DIR / relative_document_path(user_id, document_id)
    path.unlink(missing_ok=True)


def delete_user_files(
    user_id: int
) -> None:
    """
    Remove every stored PDF belonging to a user.
    """

    shutil.rmtree(
        UPLOAD_DIR / str(int(user_id)),
        ignore_errors=True
    )
