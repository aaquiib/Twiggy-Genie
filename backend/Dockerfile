FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.11 /uv /bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev
COPY . .
ENV PATH="/app/.venv/bin:$PATH" HOST=0.0.0.0 FORWARDED_ALLOW_IPS=* PYTHONUNBUFFERED=1
CMD ["sh", "-c", "alembic upgrade head && python -m scripts.seed && python run.py"]
