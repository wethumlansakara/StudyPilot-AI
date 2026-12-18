"""
Give an existing StudyPilot account admin rights.

    python grant_admin.py someone@example.com

The email must also be listed in ADMIN_EMAILS (backend/.env). Signing
up with a listed email is not enough on its own, because the sign-up
form doesn't prove who owns the address - so check the account really
belongs to that person before running this.
"""

import sys

from auth import ADMIN_EMAILS
from database import get_user_by_email, sync_admin_flag


def grant_admin(email: str) -> str:
    """
    Make the account an admin and return a message for the terminal.
    Raises ValueError if it isn't allowlisted or doesn't exist.
    """

    email = email.strip().lower()

    if email not in ADMIN_EMAILS:
        raise ValueError(
            "That email is not listed in ADMIN_EMAILS. "
            "Add it to backend/.env first."
        )

    user = get_user_by_email(email)

    if not user:
        raise ValueError(
            "No account uses that email yet. Register it in the app first."
        )

    if user["is_admin"]:
        return "That account is already an admin."

    sync_admin_flag(user_id=user["id"], should_be_admin=True)

    return f"Admin rights granted to account #{user['id']} ({user['name']})."


if __name__ == "__main__":

    if len(sys.argv) != 2:
        sys.exit("Usage: python grant_admin.py <email>")

    try:
        print(grant_admin(sys.argv[1]))
    except ValueError as error:
        sys.exit(f"Error: {error}")
