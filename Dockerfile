FROM node:22-slim AS site
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY data ../data
COPY games ../games
COPY mail ../mail
COPY frontend ./
RUN npm run build

FROM python:3.13-slim
COPY --from=ghcr.io/astral-sh/uv:0.11 /uv /bin/uv
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY backend ./
RUN uv sync --locked --no-dev
COPY data ../data
COPY games ../games
COPY research ../research
COPY --from=site /app/frontend/dist ../frontend/dist
ENV PATH="/app/backend/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER nobody
