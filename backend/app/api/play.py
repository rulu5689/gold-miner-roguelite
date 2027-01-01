"""Anonymous play statistics: what the game sends, and the page that shows it. Rules in app/services/visit_service.py and play_report.py."""

import secrets
import time
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials

from app.play_page import page
from app.schemas.visit import Forget, VisitReport
from app.services import visit_service
from app.services.database import StorageError
from app.services.play_report import summarise

router = APIRouter(prefix="/play", tags=["play"])
DAY = 24 * 3600
_login = HTTPBasic(auto_error=False, realm="Play statistics")


def _keep(fn, *args) -> None:
    try:
        fn(*args)
    except StorageError:
        raise HTTPException(status_code=503, detail="Play statistics can't be kept right now") from None


# The player's number is in the body, not in the address: addresses end up in the host's logs, next to IP addresses.
@router.put("/visit", status_code=204)
def record_visit(body: VisitReport) -> None:
    _keep(visit_service.record, body)


@router.post("/forget", status_code=204)
def forget_player(body: Forget) -> None:
    _keep(visit_service.forget, body.player)


def _only_for_us(request: Request, given: Annotated[HTTPBasicCredentials | None, Depends(_login)]) -> None:
    """Online the page needs REPORT_PASSWORD (any user name); without one set, it isn't there."""
    password = request.app.state.report_password
    if password is None:
        if request.app.state.published:
            raise HTTPException(status_code=404)
        return
    if given is None or not secrets.compare_digest(given.password.encode(), password.encode()):
        raise HTTPException(status_code=401, detail="Wrong password", headers={"WWW-Authenticate": 'Basic realm="Play statistics"'})


@router.get("/report", response_class=HTMLResponse, dependencies=[Depends(_only_for_us)], include_in_schema=False)
def report(days: Literal["7", "30", "365"] = "30") -> HTMLResponse:
    now = time.time()
    try:
        visits = visit_service.visits(now - int(days) * DAY)
    except StorageError:
        raise HTTPException(status_code=503, detail="The database can't be reached right now") from None
    return HTMLResponse(page(summarise(visits), int(days), now), headers={"Cache-Control": "no-store"})
