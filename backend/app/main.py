from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import config, game, play, player
from app.core.config import Settings, settings
from app.frontend import serve_frontend
from app.schemas.health import HealthResponse
from app.services import game_service


def health() -> HealthResponse:
    return HealthResponse(status="ok")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    yield
    game_service.store.close()


def create_app(settings: Settings) -> FastAPI:
    no_docs = {"docs_url": None, "redoc_url": None, "openapi_url": None} if settings.published else {}
    app = FastAPI(title=settings.app_name, version=settings.version, lifespan=lifespan, **no_docs)
    app.state.published = settings.published
    app.state.report_password = settings.report_password
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(config.router)
    if not settings.published:
        app.include_router(config.dev_router)
    app.include_router(game.router)
    app.include_router(player.router)
    app.include_router(play.router)
    app.get("/health", response_model=HealthResponse)(health)
    if settings.static_dir:
        serve_frontend(app, settings.static_dir)
    return app


app = create_app(settings)
