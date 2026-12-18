#!/bin/sh
# Without a JWT_SECRET_KEY, make a random one and keep it, so sessions
# survive a restart and nobody runs with a known key.
set -e

if [ -z "$JWT_SECRET_KEY" ]; then
    key_file=.secrets/jwt_secret_key

    if [ ! -s "$key_file" ]; then
        (umask 077 && python -c "import secrets; print(secrets.token_hex(32))" > "$key_file")
    fi

    JWT_SECRET_KEY=$(cat "$key_file")
    export JWT_SECRET_KEY
fi

exec "$@"
