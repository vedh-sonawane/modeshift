# Single-image MODESHIFT: build the Vite frontend, then serve it from the FastAPI backend so the
# whole app runs as one Render web service on one origin (no proxy, no CORS).

# ---- stage 1: build the frontend ----
FROM node:20-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- stage 2: python backend that also serves the built frontend ----
FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

# app code + runtime data (only the precomputed JSONs are needed, not data/raw)
COPY backend/ ./backend/
COPY data/census_oakville.json data/go_stations.json data/gtfs_oakville.json data/routes_oakville.json data/zones_oakville.geojson ./data/
COPY assets/ ./assets/
COPY demo_cache/ ./demo_cache/
# built SPA from stage 1 (FastAPI mounts /app/frontend/dist at /)
COPY --from=web /web/dist ./frontend/dist

ENV PYTHONUNBUFFERED=1
WORKDIR /app/backend
EXPOSE 8000
CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
