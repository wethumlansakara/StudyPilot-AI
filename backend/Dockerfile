FROM python:3.14-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

# Installed before the code is copied, so a code change doesn't repeat it
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Everything written at runtime; docker-compose.yml keeps these in volumes
RUN useradd --create-home app \
    && mkdir -p uploads .fastembed_cache .secrets \
    && chown app uploads .fastembed_cache .secrets
USER app

EXPOSE 8000

# The first start downloads the embedding model (about 90 MB)
HEALTHCHECK --interval=10s --timeout=5s --start-period=300s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"]

ENTRYPOINT ["sh", "docker-entrypoint.sh"]
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
