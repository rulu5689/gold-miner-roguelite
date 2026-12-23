from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import config, game, player
from app.core.config import settings
from app.frontend import serve_frontend
from app.schemas.health import HealthResponse

app = FastAPI(title=settings.app_name, version=settings.version)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(config.router)
app.include_router(game.router)
app.include_router(player.router)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok")


if settings.static_dir:
    serve_frontend(app, settings.static_dir)
