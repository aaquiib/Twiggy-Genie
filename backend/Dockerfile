FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.11 /uv /bin/uv
WORKDIR /app
# Compiling here instead of at every start saves most of the start-up time on a small server.
ENV UV_COMPILE_BYTECODE=1
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev
COPY . .
RUN python -m compileall -q app
ENV PATH="/app/.venv/bin:$PATH" HOST=0.0.0.0 FORWARDED_ALLOW_IPS=* PYTHONUNBUFFERED=1
# Prepare the database first, once per release: sh scripts/release.sh
CMD ["python", "run.py"]
