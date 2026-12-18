import os

from datetime import datetime, timedelta, timezone

import jwt

from dotenv import load_dotenv
from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pwdlib import PasswordHash


# ============================================================
# ENVIRONMENT VARIABLES
# ============================================================

load_dotenv()

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")

ACCESS_TOKEN_EXPIRE_MINUTES = int(
    os.getenv(
        "ACCESS_TOKEN_EXPIRE_MINUTES",
        "60"
    )
)


if not JWT_SECRET_KEY:
    raise RuntimeError(
        "JWT_SECRET_KEY is not configured in .env"
    )


# Comma-separated emails allowed to hold admin rights. Being listed
# here is not enough on its own: anyone can type any email into the
# sign-up form, so rights are only granted by running
# `python grant_admin.py <email>`. Removing an email takes the rights
# away at that person's next login.
ADMIN_EMAILS = {
    email.strip().lower()
    for email in os.getenv("ADMIN_EMAILS", "").split(",")
    if email.strip()
}


# ============================================================
# PASSWORD HASHING
# ============================================================

password_hasher = PasswordHash.recommended()


def hash_password(
    password: str
) -> str:
    """
    Hash a user's password before saving it.
    """

    return password_hasher.hash(
        password
    )


def verify_password(
    plain_password: str,
    hashed_password: str
) -> bool:
    """
    Check whether a password matches the stored hash.
    """

    return password_hasher.verify(
        plain_password,
        hashed_password
    )


# ============================================================
# CREATE JWT ACCESS TOKEN
# ============================================================

def create_access_token(
    user_id: int,
    email: str,
    minutes: int = ACCESS_TOKEN_EXPIRE_MINUTES
) -> str:

    now = datetime.now(
        timezone.utc
    )

    expiration = now + timedelta(
        minutes=minutes
    )

    payload = {
        "sub": str(user_id),
        "email": email,
        "iat": now,
        "exp": expiration
    }

    token = jwt.encode(
        payload,
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM
    )

    return token


# ============================================================
# TOKEN SECURITY
# ============================================================

security = HTTPBearer()


# ============================================================
# VERIFY JWT TOKEN
# ============================================================

def get_current_user_id(
    credentials: HTTPAuthorizationCredentials = Depends(
        security
    )
) -> int:

    token = credentials.credentials

    try:

        payload = jwt.decode(
            token,
            JWT_SECRET_KEY,
            algorithms=[
                JWT_ALGORITHM
            ]
        )

        user_id = payload.get(
            "sub"
        )

        if user_id is None:

            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token."
            )

        return int(
            user_id
        )

    except jwt.ExpiredSignatureError:

        raise HTTPException(
            status_code=401,
            detail="Authentication token has expired."
        )

    except jwt.InvalidTokenError:

        raise HTTPException(
            status_code=401,
            detail="Invalid authentication token."
        )