"""Save codes: a player's progress under a short code, to carry on in another browser without an account."""

import secrets

from pydantic import ValidationError

from app.schemas.player import PlayerSave
from app.services.database import StorageError
from app.services.storage import database

#: No vowels (no accidental words) and nothing that looks alike (0/O, 1/I/L).
ALPHABET = "23456789BCDFGHJKMNPQRSTVWXZ"
CODE_LENGTH = 8


class SaveNotFoundError(KeyError):
    pass


def _database():
    if database is None:
        raise StorageError("This server has no database")
    return database


def available() -> bool:
    return database is not None


def _tidy(code: str) -> str:
    return "".join(c for c in code.upper() if c.isalnum())


def create(save: PlayerSave) -> str:
    """Keep a save under a new code (about 280 billion of them, so nobody guesses one)."""
    db = _database()
    code = "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))
    while db.load_player(code) is not None:
        code = "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))
    db.save_player(code, save.model_dump_json())
    return code


def load(code: str) -> PlayerSave:
    data = _database().load_player(_tidy(code))
    if data is None:
        raise SaveNotFoundError(code)
    try:
        return PlayerSave.model_validate_json(data)
    except ValidationError:
        raise SaveNotFoundError(code) from None


def update(code: str, save: PlayerSave) -> None:
    load(code)  # only codes we gave out
    _database().save_player(_tidy(code), save.model_dump_json())
