"""The database the app uses (None: nothing is kept across restarts)."""

from app.core.config import settings
from app.services.database import Database

database = Database(settings.database_url) if settings.database_url else None
