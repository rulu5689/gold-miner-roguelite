# The whole game as one service: the backend serves the API and the built frontend.
#   docker build -t one-more-rock . && docker run -p 10000:10000 one-more-rock

FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim
WORKDIR /srv
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY --from=web /web/dist ./static
# The licences of what ships to players have to travel with the game
COPY THIRD_PARTY_NOTICES.md ./static/THIRD_PARTY_NOTICES.txt
RUN useradd --no-create-home player
USER player
ENV STATIC_DIR=/srv/static CORS_ORIGINS="" PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
EXPOSE 10000
# One process only: runs live in its memory
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-10000}"]
