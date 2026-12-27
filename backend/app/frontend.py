"""Serves the built game (frontend/dist) from the backend, so publishing needs only one service."""

import json
import re
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware
from starlette.responses import JSONResponse, Response
from starlette.types import Scope

from app.services.player_service import ALPHABET, CODE_LENGTH

#: What the guide to the home screen may put in the address the game opens with there: a save code, or "new" for none.
SAVE = re.compile(f"new|[{ALPHABET}]{{{CODE_LENGTH}}}")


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
    manifest = Path(directory) / "manifest.json"
    if manifest.is_file():

        @app.get("/manifest.json", include_in_schema=False)
        def about_the_app(save: str = "") -> JSONResponse:
            """On an iPhone's home screen the game can't see the browser's storage, so its address brings the save code."""
            about = json.loads(manifest.read_text())
            if SAVE.fullmatch(save):
                about["start_url"] = f"/?save={save}"
            return JSONResponse(about, headers={"Cache-Control": "no-store" if save else "no-cache"})

    app.mount("/", GameFiles(directory=directory, html=True), name="frontend")
