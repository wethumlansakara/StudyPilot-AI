"""
StudyPilot API tests: auth, subjects, saved questions, admin
authorization, the weak-topic practice loop and PDF citation
previews.

Run from backend/:  pytest
"""

import asyncio
import inspect
import io
import threading

from datetime import datetime, timedelta, timezone

import httpx
import jwt
import numpy as np
import psycopg
import pymupdf
import pytest

from fastapi import HTTPException
from PIL import Image

import auth
import database
import grant_admin
import main
import storage

from conftest import TEST_PASSWORD

# FastAPI's HTTPBearer has answered a missing token with 401 or 403
# depending on the version, so accept either.
UNAUTHENTICATED = (401, 403)


# ============================================================
# AUTH
# ============================================================

def test_register_returns_token_and_user(client, unique_email):
    email = unique_email("register")

    response = client.post(
        "/auth/register",
        json={
            "name": "  Pytest Register  ",
            "email": email.upper(),
            "password": TEST_PASSWORD,
        },
    )

    try:
        assert response.status_code == 200, response.text

        body = response.json()

        assert body["token_type"] == "bearer"
        assert body["access_token"]
        assert body["user"]["name"] == "Pytest Register"
        assert body["user"]["email"] == email  # normalised to lowercase
        assert body["user"]["is_admin"] is False

    finally:
        if response.status_code == 200:
            database.delete_user(response.json()["user"]["id"])


def test_register_rejects_duplicate_email(client, make_user):
    user = make_user("dup")

    response = client.post(
        "/auth/register",
        json={"name": "Again", "email": user["email"], "password": TEST_PASSWORD},
    )

    assert response.status_code == 409


def test_register_validates_input(client, unique_email):
    short_password = client.post(
        "/auth/register",
        json={"name": "X", "email": unique_email(), "password": "short"},
    )

    bad_email = client.post(
        "/auth/register",
        json={"name": "X", "email": "not-an-email", "password": TEST_PASSWORD},
    )

    blank_name = client.post(
        "/auth/register",
        json={"name": "   ", "email": unique_email(), "password": TEST_PASSWORD},
    )

    assert short_password.status_code == 400
    assert bad_email.status_code == 400
    assert blank_name.status_code == 400


def test_login_and_token_identify_the_user(client, make_user):
    user = make_user("login")

    login = client.post(
        "/auth/login",
        json={"email": user["email"], "password": TEST_PASSWORD},
    )

    assert login.status_code == 200, login.text

    token = login.json()["access_token"]
    payload = jwt.decode(
        token,
        auth.JWT_SECRET_KEY,
        algorithms=[auth.JWT_ALGORITHM],
    )

    assert payload["sub"] == str(user["id"])
    assert payload["email"] == user["email"]

    me = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})

    assert me.status_code == 200
    assert me.json()["id"] == user["id"]
    assert me.json()["email"] == user["email"]


def test_login_rejects_invalid_credentials(client, make_user, unique_email):
    user = make_user("badlogin")

    wrong_password = client.post(
        "/auth/login",
        json={"email": user["email"], "password": "Wrong-Password-1"},
    )

    unknown_email = client.post(
        "/auth/login",
        json={"email": unique_email("nobody"), "password": TEST_PASSWORD},
    )

    assert wrong_password.status_code == 401
    assert unknown_email.status_code == 401
    # Same message either way, so emails can't be probed
    assert wrong_password.json()["detail"] == unknown_email.json()["detail"]


def test_protected_route_rejects_missing_or_bad_tokens(client, make_user):
    user = make_user("tokens")

    expired = jwt.encode(
        {
            "sub": str(user["id"]),
            "exp": datetime.now(timezone.utc) - timedelta(minutes=1),
        },
        auth.JWT_SECRET_KEY,
        algorithm=auth.JWT_ALGORITHM,
    )

    forged = jwt.encode(
        {"sub": str(user["id"])},
        "not-the-real-secret-but-long-enough-for-hs256",
        algorithm=auth.JWT_ALGORITHM,
    )

    assert client.get("/auth/me").status_code in UNAUTHENTICATED

    for token in ("garbage", expired, forged):
        response = client.get(
            "/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )

        assert response.status_code == 401, token


# ============================================================
# SUBJECTS
# ============================================================

def test_subject_create_list_get_delete(client, make_user):
    user = make_user("subjects")

    created = client.post(
        "/subjects",
        headers=user["headers"],
        json={"name": "  Networks  ", "description": "CS2031"},
    )

    assert created.status_code == 200, created.text

    subject = created.json()["subject"]

    assert subject["name"] == "Networks"

    listed = client.get("/subjects", headers=user["headers"]).json()

    assert listed["total_subjects"] == 1
    assert listed["subjects"][0]["id"] == subject["id"]

    fetched = client.get(f"/subjects/{subject['id']}", headers=user["headers"])

    assert fetched.status_code == 200
    assert fetched.json()["subject"]["description"] == "CS2031"

    deleted = client.delete(f"/subjects/{subject['id']}", headers=user["headers"])

    assert deleted.status_code == 200
    assert client.get(
        f"/subjects/{subject['id']}", headers=user["headers"]
    ).status_code == 404


def test_subject_update_renames_and_guards_ownership(client, make_user, make_subject):
    owner = make_user("editsubject")
    intruder = make_user("editintruder")
    subject = make_subject(owner, "Old Name")
    make_subject(owner, "Taken Name")

    updated = client.patch(
        f"/subjects/{subject['id']}",
        headers=owner["headers"],
        json={"name": "  New Name  ", "description": "  Week 1-6  "},
    )

    assert updated.status_code == 200, updated.text
    assert updated.json()["subject"]["name"] == "New Name"
    assert updated.json()["subject"]["description"] == "Week 1-6"

    # Same-name save (e.g. only the description changed) is fine
    assert client.patch(
        f"/subjects/{subject['id']}",
        headers=owner["headers"],
        json={"name": "new name", "description": ""},
    ).status_code == 200

    assert client.get(
        f"/subjects/{subject['id']}", headers=owner["headers"]
    ).json()["subject"]["description"] is None

    assert client.patch(
        f"/subjects/{subject['id']}",
        headers=owner["headers"],
        json={"name": "taken name"},
    ).status_code == 409

    assert client.patch(
        f"/subjects/{subject['id']}",
        headers=owner["headers"],
        json={"name": "   "},
    ).status_code == 400

    assert client.patch(
        f"/subjects/{subject['id']}",
        headers=intruder["headers"],
        json={"name": "Hijacked"},
    ).status_code == 404

    listed = client.get("/subjects", headers=owner["headers"]).json()["subjects"]
    row = next(item for item in listed if item["id"] == subject["id"])

    assert row["name"] == "new name"
    assert row["total_quizzes"] == 0
    assert row["total_flashcard_decks"] == 0


def test_subject_rejects_blank_name(client, make_user):
    user = make_user("blanksubject")

    response = client.post("/subjects", headers=user["headers"], json={"name": "  "})

    assert response.status_code == 400


def test_subjects_are_private_to_their_owner(client, make_user, make_subject):
    owner = make_user("owner")
    intruder = make_user("intruder")
    subject = make_subject(owner, "Owner Only")

    assert client.get("/subjects").status_code in UNAUTHENTICATED

    assert client.get(
        f"/subjects/{subject['id']}", headers=intruder["headers"]
    ).status_code == 404

    assert client.delete(
        f"/subjects/{subject['id']}", headers=intruder["headers"]
    ).status_code == 404

    assert client.get("/subjects", headers=intruder["headers"]).json()["total_subjects"] == 0

    # Still there for the owner
    assert client.get(
        f"/subjects/{subject['id']}", headers=owner["headers"]
    ).status_code == 200


# ============================================================
# SAVED QUESTIONS
# ============================================================

def test_saved_question_create_and_duplicate_update(client, make_user, make_subject):
    user = make_user("saved")
    subject = make_subject(user, "Saved Subject")

    first = client.post(
        "/saved-questions",
        headers=user["headers"],
        json={
            "subject_id": subject["id"],
            "question": "  What is TCP?  ",
            "answer": "A transport protocol.",
            "citations": [{"filename": "net.pdf", "page": 3}],
        },
    )

    assert first.status_code == 200, first.text

    body = first.json()
    item = body["saved_question"]

    assert body["already_saved"] is False
    assert item["source_type"] == "ai_chat"  # default
    assert item["question"] == "What is TCP?"
    assert item["subject_name"] == "Saved Subject"
    assert item["citations"] == [{"filename": "net.pdf", "page": 3}]

    again = client.post(
        "/saved-questions",
        headers=user["headers"],
        json={
            "subject_id": subject["id"],
            "source_type": "quiz",
            "question": "What is TCP?",
            "answer": "Updated answer.",
        },
    )

    assert again.status_code == 200
    assert again.json()["already_saved"] is True
    assert again.json()["saved_question"]["id"] == item["id"]
    assert again.json()["saved_question"]["answer"] == "Updated answer."
    assert again.json()["saved_question"]["source_type"] == "quiz"

    listed = client.get("/saved-questions", headers=user["headers"]).json()

    assert listed["total_saved_questions"] == 1


def test_saved_question_keeps_what_the_source_viewer_needs(client, make_user):
    user = make_user("savedcitation")
    citation = {
        "filename": "net.pdf", "page": 3,
        "document_id": 42, "snippet": "Routers forward packets.",
    }

    saved = client.post(
        "/saved-questions",
        headers=user["headers"],
        json={"question": "Q?", "answer": "A.", "citations": [citation]},
    )

    assert saved.status_code == 200, saved.text

    listed = client.get("/saved-questions", headers=user["headers"]).json()

    assert listed["saved_questions"][0]["citations"] == [citation]


def test_saved_question_validation(client, make_user):
    owner = make_user("savedowner")
    other = make_user("savedother")

    other_subject = client.post(
        "/subjects", headers=other["headers"], json={"name": "Not Yours"}
    ).json()["subject"]

    blank = client.post(
        "/saved-questions",
        headers=owner["headers"],
        json={"question": "   ", "answer": "x"},
    )

    bad_source = client.post(
        "/saved-questions",
        headers=owner["headers"],
        json={"source_type": "bogus", "question": "q", "answer": "a"},
    )

    foreign_subject = client.post(
        "/saved-questions",
        headers=owner["headers"],
        json={"subject_id": other_subject["id"], "question": "q", "answer": "a"},
    )

    no_token = client.post(
        "/saved-questions",
        json={"question": "q", "answer": "a"},
    )

    assert blank.status_code == 400
    assert bad_source.status_code == 422
    assert foreign_subject.status_code == 404
    assert no_token.status_code in UNAUTHENTICATED


def test_saved_questions_filter_by_subject_newest_first(client, make_user, make_subject):
    user = make_user("savedfilter")
    networks = make_subject(user, "Networks")
    maths = make_subject(user, "Maths")

    for subject, question in (
        (networks, "Q1 networks"),
        (maths, "Q2 maths"),
        (networks, "Q3 networks"),
    ):
        response = client.post(
            "/saved-questions",
            headers=user["headers"],
            json={"subject_id": subject["id"], "question": question, "answer": "a"},
        )

        assert response.status_code == 200

    everything = client.get("/saved-questions", headers=user["headers"]).json()

    assert [q["question"] for q in everything["saved_questions"]] == [
        "Q3 networks",
        "Q2 maths",
        "Q1 networks",
    ]

    networks_only = client.get(
        f"/saved-questions?subject_id={networks['id']}",
        headers=user["headers"],
    ).json()

    assert networks_only["total_saved_questions"] == 2
    assert {q["subject_name"] for q in networks_only["saved_questions"]} == {"Networks"}


def test_saved_question_delete_ownership(client, make_user):
    owner = make_user("delowner")
    other = make_user("delother")

    item = client.post(
        "/saved-questions",
        headers=owner["headers"],
        json={"question": "Keep it private?", "answer": "Yes"},
    ).json()["saved_question"]

    assert client.get("/saved-questions", headers=other["headers"]).json()[
        "total_saved_questions"
    ] == 0

    assert client.delete(
        f"/saved-questions/{item['id']}", headers=other["headers"]
    ).status_code == 404

    assert client.delete(
        f"/saved-questions/{item['id']}", headers=owner["headers"]
    ).status_code == 200

    assert client.delete(
        f"/saved-questions/{item['id']}", headers=owner["headers"]
    ).status_code == 404


def test_deleting_subject_keeps_its_bookmarks(client, make_user, make_subject):
    user = make_user("keepbookmark")
    subject = make_subject(user, "Short-lived")

    item = client.post(
        "/saved-questions",
        headers=user["headers"],
        json={"subject_id": subject["id"], "question": "Survives?", "answer": "Yes"},
    ).json()["saved_question"]

    client.delete(f"/subjects/{subject['id']}", headers=user["headers"])

    remaining = client.get("/saved-questions", headers=user["headers"]).json()["saved_questions"]

    assert [q["id"] for q in remaining] == [item["id"]]
    assert remaining[0]["subject_id"] is None
    assert remaining[0]["subject_name"] is None


# ============================================================
# ADMIN AUTHORIZATION
# ============================================================

def test_admin_endpoints_reject_non_admins(client, make_user):
    user = make_user("notadmin")

    assert client.get("/admin/stats").status_code in UNAUTHENTICATED

    for path in ("/admin/stats", "/admin/users"):
        response = client.get(path, headers=user["headers"])

        assert response.status_code == 403, path

    assert client.delete(
        f"/admin/users/{user['id']}", headers=user["headers"]
    ).status_code == 403


def test_admin_endpoints_allow_admins(client, make_user, unique_email, monkeypatch):
    admin_email = unique_email("admin")
    monkeypatch.setattr(main, "ADMIN_EMAILS", {admin_email})

    admin = make_user("admin", email=admin_email)
    member = make_user("member")
    database.sync_admin_flag(admin["id"], True)

    stats = client.get("/admin/stats", headers=admin["headers"])
    users = client.get("/admin/users", headers=admin["headers"])

    assert stats.status_code == 200, stats.text
    assert users.status_code == 200, users.text
    assert stats.json()["total_saved_questions"] >= 0
    assert member["email"] in {u["email"] for u in users.json()["users"]}

    # An admin can remove other accounts, but not their own from here
    assert client.delete(
        f"/admin/users/{admin['id']}", headers=admin["headers"]
    ).status_code == 400

    assert client.delete(
        f"/admin/users/{member['id']}", headers=admin["headers"]
    ).status_code == 200

    assert client.get("/auth/me", headers=member["headers"]).status_code == 404


def test_admin_flag_is_revoked_on_login_when_removed_from_allowlist(
    client, make_user, unique_email, monkeypatch
):
    admin_email = unique_email("exadmin")
    monkeypatch.setattr(main, "ADMIN_EMAILS", {admin_email})

    user = make_user("exadmin", email=admin_email)
    database.sync_admin_flag(user["id"], True)

    assert client.get("/admin/stats", headers=user["headers"]).status_code == 200

    monkeypatch.setattr(main, "ADMIN_EMAILS", set())

    login = client.post(
        "/auth/login",
        json={"email": admin_email, "password": TEST_PASSWORD},
    )

    assert login.json()["user"]["is_admin"] is False
    assert client.get("/admin/stats", headers=user["headers"]).status_code == 403


def test_allowlisted_email_never_becomes_admin_by_signing_up_or_in(
    client, make_user, unique_email, monkeypatch
):
    admin_email = unique_email("claimed")
    monkeypatch.setattr(main, "ADMIN_EMAILS", {admin_email})

    user = make_user("claimed", email=admin_email)

    login = client.post(
        "/auth/login",
        json={"email": admin_email, "password": TEST_PASSWORD},
    )

    assert user["is_admin"] is False
    assert login.json()["user"]["is_admin"] is False
    assert client.get("/admin/stats", headers=user["headers"]).status_code == 403


def test_grant_admin_script(client, make_user, unique_email, monkeypatch):
    admin_email = unique_email("granted")
    user = make_user("granted", email=admin_email)

    with pytest.raises(ValueError, match="ADMIN_EMAILS"):
        grant_admin.grant_admin(admin_email)

    monkeypatch.setattr(main, "ADMIN_EMAILS", {admin_email})
    monkeypatch.setattr(grant_admin, "ADMIN_EMAILS", {admin_email})

    grant_admin.grant_admin(admin_email.upper())

    assert client.get("/admin/stats", headers=user["headers"]).status_code == 200

    # Still an admin after the next login, as the email is on the list
    login = client.post(
        "/auth/login",
        json={"email": admin_email, "password": TEST_PASSWORD},
    )

    assert login.json()["user"]["is_admin"] is True


# ============================================================
# WEAK TOPICS -> PRACTICE TOPIC LOOP
# ============================================================

def test_progress_weak_topics_include_their_subject(client, make_user, make_subject):
    user = make_user("weak")
    subject = make_subject(user, "Networks")

    # Seed a quiz directly (no LLM call) with two topics
    quiz = database.create_quiz(
        user_id=user["id"],
        subject_id=subject["id"],
        document_id=None,
        title="Seeded quiz",
        model_used="pytest",
        questions=[
            {"type": "mcq", "topic": "Subnetting", "question": "Q1",
             "options": ["a", "b"], "correct_answer": "a", "explanation": ""},
            {"type": "mcq", "topic": "Subnetting", "question": "Q2",
             "options": ["a", "b"], "correct_answer": "a", "explanation": ""},
            {"type": "mcq", "topic": "Routing", "question": "Q3",
             "options": ["a", "b"], "correct_answer": "a", "explanation": ""},
        ],
    )

    answers = {"Q1": "b", "Q2": "b", "Q3": "a"}  # Subnetting 0%, Routing 100%

    attempt = client.post(
        f"/quizzes/{quiz['id']}/attempts",
        headers=user["headers"],
        json={
            "answers": [
                {"question_id": q["id"], "answer": answers[q["question_text"]]}
                for q in quiz["questions"]
            ]
        },
    )

    assert attempt.status_code == 200, attempt.text

    progress = client.get("/progress", headers=user["headers"])

    assert progress.status_code == 200, progress.text

    weakest = progress.json()["weak_topics"][0]

    assert weakest["topic"] == "Subnetting"
    assert float(weakest["accuracy_percent"]) == 0
    assert weakest["subject_id"] == subject["id"]
    assert weakest["subject_name"] == "Networks"


def test_quiz_focus_topic_creates_targeted_practice_quiz(
    client, make_user, make_subject, monkeypatch
):
    user = make_user("practice")
    subject = make_subject(user, "Networks")

    captured = {}

    # Stand-ins for uploaded material and the LLM, so the test is
    # fast, free and deterministic.
    monkeypatch.setattr(
        main,
        "get_subject_chunks",
        lambda **kwargs: [{"filename": "net.pdf", "page": 1, "text": "Subnets..."}],
    )

    async def fake_generate_quiz_questions(
        chunks, num_mcq, num_written, exam_mode=False,
        focus_topics=None, practice_topic=None
    ):
        captured["practice_topic"] = practice_topic
        captured["counts"] = (num_mcq, num_written)

        return (
            [{"type": "mcq", "topic": practice_topic, "question": "Drill?",
              "options": ["a", "b"], "correct_answer": "a", "explanation": "e"}],
            "fake-model",
        )

    monkeypatch.setattr(main, "generate_quiz_questions", fake_generate_quiz_questions)

    response = client.post(
        "/quizzes",
        headers=user["headers"],
        json={
            "subject_id": subject["id"],
            "num_mcq": 5,
            "num_written": 0,
            "focus_topic": "  Subnetting  ",
        },
    )

    assert response.status_code == 200, response.text
    assert captured == {"practice_topic": "Subnetting", "counts": (5, 0)}

    quiz = response.json()["quiz"]

    assert quiz["title"] == "Practice - Subnetting"
    assert quiz["questions"][0]["topic"] == "Subnetting"


# ============================================================
# PDF CITATION PREVIEW
# ============================================================

# Long enough (~2,000 chars) to be split into overlapping chunks
LONG_PAGE_TEXT = " ".join(
    f"Sentence {n:03d} explains how routers forward packets."
    for n in range(1, 41)
)


def make_pdf(page_texts):
    pdf = pymupdf.open()

    for text in page_texts:
        page = pdf.new_page()
        page.insert_textbox(page.rect + (50, 50, -50, -50), text, fontsize=9)

    data = pdf.tobytes()
    pdf.close()

    return data


def upload_pdf(client, user, subject, filename="lecture.pdf", pages=None):
    pdf_bytes = make_pdf(pages or ["Page one: the OSI model.", LONG_PAGE_TEXT])

    response = client.post(
        f"/upload-pdf?subject_id={subject['id']}",
        headers=user["headers"],
        files={"file": (filename, pdf_bytes, "application/pdf")},
    )

    assert response.status_code == 200, response.text

    return response.json(), pdf_bytes


def test_document_file_is_served_inline_to_its_owner_only(
    client, make_user, make_subject
):
    owner = make_user("pdfowner")
    intruder = make_user("pdfintruder")
    subject = make_subject(owner, "Networks")

    uploaded, pdf_bytes = upload_pdf(client, owner, subject, "Lecture_02.pdf")
    document_id = uploaded["document_id"]

    assert uploaded["original_file_stored"] is True

    response = client.get(
        f"/documents/{document_id}/file", headers=owner["headers"]
    )

    assert response.status_code == 200, response.text
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["content-disposition"].startswith("inline")
    assert "Lecture_02.pdf" in response.headers["content-disposition"]
    assert response.content == pdf_bytes

    assert client.get(
        f"/documents/{document_id}/file", headers=intruder["headers"]
    ).status_code == 404

    assert client.get(
        f"/documents/{document_id}/file"
    ).status_code in UNAUTHENTICATED

    assert client.get(
        "/documents/999999999/file", headers=owner["headers"]
    ).status_code == 404


def test_page_preview_rebuilds_page_text_without_overlap(
    client, make_user, make_subject
):
    user = make_user("pagetext")
    other = make_user("pagetextother")
    subject = make_subject(user, "Networks")

    uploaded, pdf_bytes = upload_pdf(client, user, subject)
    document_id = uploaded["document_id"]

    # Exactly what upload extracted for page 2, before chunking
    with pymupdf.open(stream=pdf_bytes, filetype="pdf") as pdf:
        expected = main.clean_text(pdf.load_page(1).get_text("text"))

    assert len(main.create_chunks(expected)) > 1  # really overlapping

    response = client.get(
        f"/documents/{document_id}/pages/2", headers=user["headers"]
    )

    assert response.status_code == 200, response.text

    body = response.json()

    assert body["text"] == expected
    assert body["page"] == 2
    assert body["total_pages"] == 2
    assert body["has_file"] is True

    for bad_page in (0, 3):
        assert client.get(
            f"/documents/{document_id}/pages/{bad_page}",
            headers=user["headers"],
        ).status_code == 404

    assert client.get(
        f"/documents/{document_id}/pages/1", headers=other["headers"]
    ).status_code == 404


def test_older_document_without_stored_file_falls_back_to_text(
    client, make_user, make_subject
):
    user = make_user("oldpdf")
    subject = make_subject(user, "Networks")

    uploaded, _ = upload_pdf(client, user, subject)
    document_id = uploaded["document_id"]

    # Simulate a document uploaded before PDFs were kept on disk
    storage.delete_document_file(user["id"], document_id)
    database.set_document_file_path(document_id, user["id"], None)

    file_response = client.get(
        f"/documents/{document_id}/file", headers=user["headers"]
    )

    assert file_response.status_code == 404
    assert "page text preview" in file_response.json()["detail"]

    page = client.get(
        f"/documents/{document_id}/pages/1", headers=user["headers"]
    ).json()

    assert page["has_file"] is False
    assert "OSI model" in page["text"]


def test_stored_pdfs_are_deleted_with_their_document_subject_or_user(
    client, make_user, make_subject
):
    user = make_user("pdfcleanup")
    keep_subject = make_subject(user, "Keep")
    drop_subject = make_subject(user, "Drop")

    def stored_path(document_id):
        return storage.UPLOAD_DIR / storage.relative_document_path(
            user["id"], document_id
        )

    doc_a = upload_pdf(client, user, keep_subject, "a.pdf")[0]["document_id"]
    doc_b = upload_pdf(client, user, drop_subject, "b.pdf")[0]["document_id"]
    doc_c = upload_pdf(client, user, keep_subject, "c.pdf")[0]["document_id"]

    assert all(stored_path(d).is_file() for d in (doc_a, doc_b, doc_c))

    client.delete(f"/documents/{doc_a}", headers=user["headers"])
    assert not stored_path(doc_a).exists()

    client.delete(f"/subjects/{drop_subject['id']}", headers=user["headers"])
    assert not stored_path(doc_b).exists()
    assert stored_path(doc_c).is_file()

    client.request(
        "DELETE", "/auth/me", headers=user["headers"],
        json={"password": TEST_PASSWORD},
    )
    assert not (storage.UPLOAD_DIR / str(user["id"])).exists()


def test_ask_sources_carry_document_page_and_snippet(
    client, make_user, make_subject, monkeypatch
):
    user = make_user("asksources")
    subject = make_subject(user, "Networks")

    uploaded, _ = upload_pdf(client, user, subject)
    document_id = uploaded["document_id"]

    async def fake_call_openrouter(messages, *args, **kwargs):
        return "Routers forward packets.", "fake-model"

    monkeypatch.setattr(main, "OPENROUTER_API_KEY", "test-key")
    monkeypatch.setattr(main, "call_openrouter", fake_call_openrouter)

    response = client.post(
        "/ask",
        headers=user["headers"],
        json={"question": "How do routers forward packets?", "document_id": document_id},
    )

    assert response.status_code == 200, response.text

    sources = response.json()["sources"]

    assert sources
    assert len({(s["document_id"], s["page"]) for s in sources}) == len(sources)

    for source in sources:
        assert source["document_id"] == document_id
        assert source["filename"] == "lecture.pdf"
        assert source["page"] in (1, 2)
        assert source["snippet"]


# ============================================================
# LLM ROUTING, JSON PARSING AND EMBEDDINGS
# ============================================================

PRIMARY = "primary/model:free"
FALLBACK = "fallback/router"


@pytest.fixture
def fake_models(monkeypatch):
    """
    Route call_openrouter through a scripted request_completion:
    `script[model]` is either an answer string or an exception.
    Returns the list of models that were actually called.
    """

    calls = []
    script = {}

    async def fake_request_completion(client, model, messages):
        calls.append(model)
        outcome = script[model]

        if isinstance(outcome, Exception):
            raise outcome

        return outcome, model

    monkeypatch.setattr(main, "OPENROUTER_API_KEY", "test-key")
    monkeypatch.setattr(main, "OPENROUTER_MODEL", PRIMARY)
    monkeypatch.setattr(main, "OPENROUTER_FALLBACK_MODEL", FALLBACK)
    monkeypatch.setattr(main, "request_completion", fake_request_completion)

    return script, calls


def run_llm():
    return asyncio.run(main.call_openrouter([{"role": "user", "content": "hi"}]))


@pytest.mark.parametrize("status", [404, 429, 502, 503])
def test_llm_falls_back_when_primary_is_unavailable(fake_models, status):
    script, calls = fake_models
    script[PRIMARY] = main.OpenRouterError(status, "busy")
    script[FALLBACK] = "fallback answer"

    assert run_llm() == ("fallback answer", FALLBACK)
    assert calls == [PRIMARY, FALLBACK]


def test_llm_falls_back_on_timeout(fake_models):
    script, calls = fake_models
    script[PRIMARY] = httpx.ReadTimeout("slow")
    script[FALLBACK] = "fallback answer"

    assert run_llm() == ("fallback answer", FALLBACK)


def test_llm_uses_primary_when_it_works(fake_models):
    script, calls = fake_models
    script[PRIMARY] = "primary answer"

    assert run_llm() == ("primary answer", PRIMARY)
    assert calls == [PRIMARY]


def test_llm_does_not_fall_back_on_non_retryable_errors(fake_models):
    script, calls = fake_models
    script[PRIMARY] = main.OpenRouterError(401, "bad key")

    with pytest.raises(HTTPException) as error:
        run_llm()

    # Never 401: the website would take that for an expired session
    assert error.value.status_code == 502
    assert "bad key" not in error.value.detail
    assert calls == [PRIMARY]


def test_llm_reports_fallback_error_when_both_fail(fake_models):
    script, calls = fake_models
    script[PRIMARY] = main.OpenRouterError(429, "rate limited")
    script[FALLBACK] = main.OpenRouterError(503, "overloaded")

    with pytest.raises(HTTPException) as error:
        run_llm()

    assert error.value.status_code == 503
    assert "overloaded" not in error.value.detail


def test_quiz_parser_accepts_fenced_and_wrapped_json():
    question = {
        "type": "mcq", "topic": "TCP", "question": "Q?",
        "options": ["a", "b", "c", "d"], "correct_answer": "a",
        "explanation": "e",
    }

    import json as json_module

    fenced = f"```json\n{json_module.dumps([question])}\n```"
    wrapped = json_module.dumps({"questions": [question]})
    with_preamble = f"Here is your quiz:\n{json_module.dumps([question])}"

    for raw in (fenced, wrapped, with_preamble):
        parsed = main.parse_quiz_questions(raw)

        assert len(parsed) == 1, raw
        assert parsed[0]["question"] == "Q?"


def test_embeddings_are_384_dim_unit_vectors():
    vectors = main.embed_texts(["routers forward packets", "photosynthesis in plants"])

    assert vectors.shape == (2, 384)
    assert np.allclose(np.linalg.norm(vectors, axis=1), 1.0, atol=1e-5)

    query = main.embed_text("how do routers forward packets?")

    # Related text scores clearly higher than unrelated text
    assert float(query @ vectors[0]) > float(query @ vectors[1]) + 0.2


# ============================================================
# LIMITS, ERRORS, THREADING AND THE CONNECTION POOL
# ============================================================

def post_file(client, user, data, filename="lecture.pdf"):
    return client.post(
        "/upload-pdf",
        headers=user["headers"],
        files={"file": (filename, data, "application/pdf")},
    )


def test_upload_rejects_large_files(client, make_user, monkeypatch):
    user = make_user("bigfile")

    # Refused from its Content-Length, before anything is parsed
    monkeypatch.setattr(main, "MAX_UPLOAD_BODY_BYTES", 500)
    declared = post_file(client, user, b"x" * 1000)

    # No Content-Length: refused once too much has arrived
    streamed = client.post(
        "/upload-pdf",
        headers={
            **user["headers"],
            "Content-Type": "multipart/form-data; boundary=b",
        },
        content=(b"x" * 100 for _ in range(10)),
    )

    # Inside the multipart allowance, but the file itself is too big
    monkeypatch.setattr(main, "MAX_UPLOAD_BODY_BYTES", 5000)
    monkeypatch.setattr(main, "MAX_UPLOAD_BYTES", 500)
    by_file_size = post_file(client, user, b"x" * 1000)

    for response in (declared, streamed, by_file_size):
        assert response.status_code == 413, response.text
        assert "too large" in response.json()["detail"]


def test_upload_rejects_long_damaged_and_locked_pdfs(client, make_user, monkeypatch):
    user = make_user("badpdf")
    monkeypatch.setattr(main, "MAX_PDF_PAGES", 2)

    too_long = post_file(client, user, make_pdf(["one", "two", "three"]))
    damaged = post_file(client, user, b"this is not a pdf")

    pdf = pymupdf.open()
    pdf.new_page()
    locked = post_file(client, user, pdf.tobytes(
        encryption=pymupdf.PDF_ENCRYPT_AES_256, user_pw="secret", owner_pw="secret"
    ))

    for response, text in (
        (too_long, "3 pages"), (damaged, "could not be read"), (locked, "password"),
    ):
        assert response.status_code == 400, response.text
        assert text in response.json()["detail"]


def test_long_text_is_rejected_with_a_readable_message(client, make_user):
    user = make_user("longtext")

    response = client.post(
        "/ask",
        headers=user["headers"],
        json={"question": "x" * (main.MAX_QUESTION_LENGTH + 1)},
    )

    assert response.status_code == 400
    assert response.json()["detail"].startswith("Question is too long")

    huge = client.post(
        "/ask",
        headers=user["headers"],
        json={"question": "x" * (main.MAX_JSON_BODY_BYTES + 1)},
    )

    assert huge.status_code == 413


def test_internal_errors_are_logged_but_not_returned(
    client, make_user, monkeypatch, caplog
):
    user = make_user("hiddenerror")
    secret = "connection to 10.1.2.3 failed for user postgres"

    def broken(*args, **kwargs):
        raise RuntimeError(secret)

    # One endpoint that handles errors itself, and one that doesn't
    monkeypatch.setattr(main, "get_subjects", broken)
    monkeypatch.setattr(main, "get_user_by_id", broken)

    headers = {**user["headers"], "Origin": "http://localhost:5173"}

    for path in ("/subjects", "/auth/me"):
        caplog.clear()
        response = client.get(path, headers=headers)

        assert response.status_code == 500
        assert secret not in response.text
        assert response.json()["detail"]
        assert response.headers["access-control-allow-origin"] == headers["Origin"]
        assert secret in caplog.text


def test_slow_ask_work_does_not_block_the_event_loop(make_user, monkeypatch):
    """
    While /ask is stuck in slow retrieval, other requests still answer.
    """

    user = make_user("concurrent")
    started, release = threading.Event(), threading.Event()

    def slow_retrieval(**kwargs):
        started.set()
        release.wait(10)

        return []

    monkeypatch.setattr(main, "OPENROUTER_API_KEY", "test-key")
    monkeypatch.setattr(main, "retrieve_chunks", slow_retrieval)

    async def scenario():
        transport = httpx.ASGITransport(app=main.app)

        async with httpx.AsyncClient(transport=transport, base_url="http://test") as api:
            ask = asyncio.create_task(
                api.post("/ask", headers=user["headers"], json={"question": "Q?"})
            )

            try:
                assert await asyncio.to_thread(started.wait, 5)

                health = await asyncio.wait_for(api.get("/health"), 5)

                assert health.status_code == 200
                assert not ask.done()
            finally:
                release.set()

            assert (await ask).status_code == 404

    asyncio.run(scenario())


def test_upload_runs_in_a_worker_thread():
    # FastAPI runs plain `def` endpoints in its thread pool
    assert not inspect.iscoroutinefunction(main.upload_pdf)


def test_connections_are_reused_and_returned_clean(client):
    first = database.get_connection()
    backend_pid = first.info.backend_pid
    first.execute("SELECT 1;")  # leaves a transaction open
    first.close()

    pids = set()

    for _ in range(5):
        connection = database.get_connection()

        assert (
            connection.info.transaction_status
            == psycopg.pq.TransactionStatus.IDLE
        )

        pids.add(connection.info.backend_pid)
        connection.close()

    assert backend_pid in pids
    assert len(pids) <= database.DB_POOL_MAX_SIZE


# ============================================================
# SELF-MARKED WRITTEN ANSWERS
# ============================================================

def test_marking_a_written_answer_changes_the_score(client, make_user, make_subject):
    user = make_user("marks")
    subject = make_subject(user, "Biology")

    quiz = database.create_quiz(
        user_id=user["id"],
        subject_id=subject["id"],
        document_id=None,
        title="Seeded quiz",
        model_used="pytest",
        questions=[
            {"type": "mcq", "topic": "Cells", "question": "Q1",
             "options": ["a", "b"], "correct_answer": "a", "explanation": ""},
            {"type": "written", "topic": "Osmosis", "question": "Q2",
             "options": None, "correct_answer": "Water moves", "explanation": ""},
        ],
    )
    mcq, written = quiz["questions"]

    attempt = client.post(
        f"/quizzes/{quiz['id']}/attempts",
        headers=user["headers"],
        json={"answers": [
            {"question_id": mcq["id"], "answer": "a"},
            {"question_id": written["id"], "answer": "Water goes across"},
        ]},
    ).json()["attempt"]

    assert float(attempt["score_percent"]) == 100
    assert attempt["graded_questions"] == 1

    def mark(question, value, who=user):
        return client.patch(
            f"/quizzes/{quiz['id']}/attempts/{attempt['id']}/answers/{question['id']}",
            headers=who["headers"],
            json={"is_correct": value},
        )

    missed = mark(written, False)

    assert missed.status_code == 200, missed.text
    assert missed.json()["attempt"]["graded_questions"] == 2
    assert float(missed.json()["attempt"]["score_percent"]) == 50

    # It counts towards weak topics as well
    topics = client.get("/progress", headers=user["headers"]).json()["weak_topics"]
    assert topics[0]["topic"] == "Osmosis"

    assert float(mark(written, True).json()["attempt"]["score_percent"]) == 100
    assert mark(written, None).json()["attempt"]["graded_questions"] == 1

    # Multiple choice is graded by the app, and only your own answers are yours
    assert mark(mcq, False).status_code == 404
    assert mark(written, True, make_user("stranger")).status_code == 404


# ============================================================
# ACCOUNT, MOVING DOCUMENTS, PAGE PICTURES AND CITATIONS
# ============================================================

def test_changing_name_and_password(client, make_user):
    user = make_user("account")
    new_password = "Another-Passw0rd"

    renamed = client.patch("/auth/me", headers=user["headers"], json={"name": "  New Name "})

    assert renamed.status_code == 200, renamed.text
    assert client.get("/auth/me", headers=user["headers"]).json()["name"] == "New Name"
    assert client.patch("/auth/me", headers=user["headers"], json={"name": " "}).status_code == 400

    def change(current, new):
        return client.post(
            "/auth/password",
            headers=user["headers"],
            json={"current_password": current, "new_password": new},
        )

    def sign_in(password):
        return client.post("/auth/login", json={"email": user["email"], "password": password}).status_code

    wrong = change("Wrong-Password-1", new_password)

    # This exact answer keeps the app from signing them out
    assert wrong.status_code == 401
    assert wrong.json()["detail"] == "Incorrect password."
    assert change(TEST_PASSWORD, "short").status_code == 400
    assert sign_in(TEST_PASSWORD) == 200

    assert change(TEST_PASSWORD, new_password).status_code == 200
    assert sign_in(TEST_PASSWORD) == 401
    assert sign_in(new_password) == 200


def test_moving_a_document_between_subjects(client, make_user, make_subject):
    user = make_user("mover")
    other = make_user("moverother")
    first = make_subject(user, "First")
    second = make_subject(user, "Second")
    foreign = make_subject(other, "Foreign")
    document_id = upload_pdf(client, user, first)[0]["document_id"]

    def move(subject_id, headers=user["headers"]):
        return client.patch(f"/documents/{document_id}", headers=headers, json={"subject_id": subject_id})

    def current():
        [document] = client.get("/documents", headers=user["headers"]).json()["documents"]
        assert document["has_file"] is True
        return document["subject_id"]

    assert move(second["id"]).status_code == 200
    assert current() == second["id"]

    assert move(foreign["id"]).status_code == 404
    assert move(foreign["id"], other["headers"]).status_code == 404
    assert current() == second["id"]

    assert move(None).status_code == 200
    assert current() is None


def test_page_pictures_and_highlights(client, make_user, make_subject):
    user = make_user("pictures")
    other = make_user("picturesother")
    subject = make_subject(user, "Networks")
    uploaded, pdf_bytes = upload_pdf(client, user, subject)
    page = f"/documents/{uploaded['document_id']}/pages/2"

    picture = client.get(f"{page}/image?width=300", headers=user["headers"])

    assert picture.status_code == 200, picture.text
    assert picture.headers["content-type"] == "image/webp"
    assert abs(Image.open(io.BytesIO(picture.content)).width - 300) <= 1

    with pymupdf.open(stream=pdf_bytes, filetype="pdf") as pdf:
        text = main.clean_text(pdf[1].get_text("text"))

    # A stored passage can begin and end in the middle of a word
    passage = main.create_chunks(text)[1]

    def boxes(wanted, headers=user["headers"]):
        return client.post(f"{page}/highlight", headers=headers, json={"text": wanted})

    found = boxes(passage).json()["boxes"]

    assert len(found) > 1
    assert all(0 <= box["x"] and box["x"] + box["width"] <= 1 for box in found)
    assert all(0 <= box["y"] and box["y"] + box["height"] <= 1 for box in found)
    assert boxes("Not on this page").json() == {"boxes": []}

    assert client.get(f"{page}/image", headers=other["headers"]).status_code == 404
    assert boxes(passage, other["headers"]).status_code == 404
    assert client.get(page.replace("/2", "/3") + "/image", headers=user["headers"]).status_code == 404


def test_turned_pages_are_highlighted_where_they_show():
    with pymupdf.open() as pdf:
        page = pdf.new_page(width=400, height=800)
        page.insert_text((20, 40), "Routers")
        page.set_rotation(90)

        [box] = main.find_passage(page, "Routers")

    # The top left corner is at the top right once it is turned
    assert box["x"] > 0.8
    assert box["y"] < 0.2


def test_ai_is_given_numbered_sources(client, make_user, make_subject, monkeypatch):
    user = make_user("numbered")
    subject = make_subject(user, "Networks")
    upload_pdf(client, user, subject)
    sent = []

    async def fake_call_openrouter(messages, *args, **kwargs):
        sent.extend(messages)
        return "Routers forward packets [1].", "fake-model"

    monkeypatch.setattr(main, "OPENROUTER_API_KEY", "test-key")
    monkeypatch.setattr(main, "call_openrouter", fake_call_openrouter)

    sources = client.post(
        "/ask",
        headers=user["headers"],
        json={
            "question": "How do routers forward packets?",
            "history": [
                {"role": "user", "content": "What is list[0]?"},
                {"role": "assistant", "content": "It is list[0], the first item [2][3]."},
            ],
        },
    ).json()["sources"]

    prompt = sent[-1]["content"]

    for number, source in enumerate(sources, start=1):
        assert f"SOURCE [{number}]\nFile: {source['filename']}\nPage: {source['page']}\n" in prompt

    assert f"SOURCE [{len(sources) + 1}]" not in prompt
    # An old number would point at another page now
    assert sent[2]["content"] == "It is list[0], the first item ."


@pytest.mark.parametrize("raw, expected", [
    (r'$\frac{1}{2} \times \sum x$', r"$\frac{1}{2} \times \sum x$"),
    (r'$\\frac{1}{2} \\beta$', r"$\frac{1}{2} \beta$"),
    (r'One\nTwo \"three\" \u00e9 \underline{x}', 'One\nTwo "three" \u00e9 \\underline{x}'),
])
def test_latex_survives_json(raw, expected):
    cards = main.parse_flashcards('[{"question": "Q", "answer": "' + raw + '"}]')

    assert cards[0]["answer"] == expected
