"""Serves the built game (frontend/dist) from the backend, so publishing needs only one service."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware
from starlette.responses import Response
from starlette.types import Scope


class GameFiles(StaticFiles):
    """Vite puts a hash in the name of everything under /assets, so browsers can keep those for good.
    The rest (index.html above all) is checked every time, so players get a new version right away."""

    async def get_response(self, path: str, scope: Scope) -> Response:
        response = await super().get_response(path, scope)
        hashed = response.status_code in (200, 304) and Path(path).parts[:1] == ("assets",)
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable" if hashed else "no-cache"
        return response


def serve_frontend(app: FastAPI, directory: str | Path) -> None:
    """Call after adding the API's routes: this answers everything they don't."""
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    app.mount("/", GameFiles(directory=directory, html=True), name="frontend")
