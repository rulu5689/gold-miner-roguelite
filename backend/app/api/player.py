"""Save code endpoints. Thin layer over app/services/player_service.py."""

from fastapi import APIRouter, HTTPException

from app.schemas.player import PlayerSave, SaveCode, SavesInfo
from app.services import player_service
from app.services.database import StorageError
from app.services.player_service import SaveNotFoundError

router = APIRouter(prefix="/player", tags=["player"])


def _handle(fn, *args):
    try:
        return fn(*args)
    except SaveNotFoundError:
        raise HTTPException(status_code=404, detail="No save with that code") from None
    except StorageError:
        raise HTTPException(status_code=503, detail="Saves can't be reached right now") from None


@router.get("/saves", response_model=SavesInfo)
def saves_info() -> SavesInfo:
    return SavesInfo(available=player_service.available())


@router.post("/saves", response_model=SaveCode, status_code=201)
def create_save(body: PlayerSave) -> SaveCode:
    """Keep this progress under a new code."""
    return SaveCode(code=_handle(player_service.create, body))


@router.get("/saves/{code}", response_model=PlayerSave)
def load_save(code: str) -> PlayerSave:
    return _handle(player_service.load, code)


@router.put("/saves/{code}", status_code=204)
def update_save(code: str, body: PlayerSave) -> None:
    _handle(player_service.update, code, body)
