"""
Shared fixtures for the StudyPilot API tests.

These tests run against the database configured in backend/.env.
Every user they create has an email on the reserved `.test` domain
and is deleted when its test finishes; deleting a user cascades to
their subjects, quizzes, saved questions, etc. A final sweep at the
end of the session removes any test user a crashed test left behind,
so the local database is left exactly as it was.
"""

import uuid

import pytest
from fastapi.testclient import TestClient

import database
import main
import storage

TEST_EMAIL_DOMAIN = "studypilot.test"
TEST_PASSWORD = "Pytest-Pass-123"


@pytest.fixture(scope="session", autouse=True)
def isolated_upload_dir(tmp_path_factory):
    """
    Store uploaded PDFs in a temporary folder for the whole run,
    so tests never touch the real backend/uploads.
    """

    real_upload_dir = storage.UPLOAD_DIR
    storage.UPLOAD_DIR = tmp_path_factory.mktemp("uploads")

    yield storage.UPLOAD_DIR

    storage.UPLOAD_DIR = real_upload_dir


def _purge_test_users():
    connection = database.get_connection()

    try:
        with connection.cursor() as cursor:
            cursor.execute(
                "DELETE FROM users WHERE email LIKE %s;",
                (f"pytest-%@{TEST_EMAIL_DOMAIN}",)
            )

        connection.commit()

    finally:
        connection.close()


@pytest.fixture(scope="session")
def client():
    with TestClient(main.app) as test_client:
        yield test_client

    _purge_test_users()


@pytest.fixture
def unique_email():
    def _unique_email(tag="user"):
        return f"pytest-{tag}-{uuid.uuid4().hex[:10]}@{TEST_EMAIL_DOMAIN}"

    return _unique_email


@pytest.fixture
def make_user(client, unique_email):
    """
    Register a throwaway user and return its id, email, token and
    ready-made auth headers. Cleaned up after the test.
    """

    created_ids = []

    def _make_user(tag="user", email=None):
        email = email or unique_email(tag)

        response = client.post(
            "/auth/register",
            json={
                "name": f"Pytest {tag}",
                "email": email,
                "password": TEST_PASSWORD,
            },
        )

        assert response.status_code == 200, response.text

        body = response.json()
        created_ids.append(body["user"]["id"])

        return {
            "id": body["user"]["id"],
            "email": email,
            "is_admin": body["user"]["is_admin"],
            "token": body["access_token"],
            "headers": {
                "Authorization": f"Bearer {body['access_token']}"
            },
        }

    yield _make_user

    # Some tests delete their own users; delete_user just returns
    # False for those.
    for user_id in created_ids:
        database.delete_user(user_id)


@pytest.fixture
def make_subject(client):
    def _make_subject(user, name="Pytest Subject"):
        response = client.post(
            "/subjects",
            headers=user["headers"],
            json={"name": name},
        )

        assert response.status_code == 200, response.text

        return response.json()["subject"]

    return _make_subject
