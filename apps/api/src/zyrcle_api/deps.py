"""What every route depends on: settings, the session service, and who is calling (a resident's
session or an operator, docs/adr/0014)."""

import uuid
from typing import Annotated

from fastapi import (
    Depends,
    Header,
    HTTPException,
    Request,
)
from sqlalchemy import select

from . import auth
from .config import Settings
from .errors import SessionError
from .models import Resident as ResidentRow
from .operator_auth import Who, operator_who
from .sessions import SessionService


def settings_dep(request: Request) -> Settings:
    return request.app.state.settings


def service_dep(request: Request) -> SessionService:
    return request.app.state.sessions


def _bearer(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "missing bearer token")
    return authorization.removeprefix("Bearer ")


async def caller_dep(
    request: Request,
    settings: Annotated[Settings, Depends(settings_dep)],
    authorization: Annotated[str | None, Header()] = None,
) -> auth.ResidentClaims:
    try:
        claims = auth.read_resident(settings, _bearer(authorization))
    except auth.AuthError as e:
        raise HTTPException(401, str(e)) from None
    # The key must still own the account (a recovery ends the old phone's session right away, and
    # a resident folded into an account no longer exists), and an email session ends when the
    # account's email changes (docs/adr/0050).
    async with request.app.state.maker() as db:
        row = (
            await db.execute(
                select(ResidentRow.owner_address, ResidentRow.email).where(
                    ResidentRow.id == claims.id
                )
            )
        ).first()
    if not auth.session_still_valid(settings, claims, *(row or (None, None))):
        raise HTTPException(401, "session ended: sign in again")
    return claims


NEEDS_PHONE = {
    "code": "needs_phone",
    "detail": "this needs the account's key: do it from the Zyrcle app on your phone",
}


async def resident_dep(claims: Annotated[auth.ResidentClaims, Depends(caller_dep)]) -> uuid.UUID:
    """A participant session signed with their key. Email sessions are refused by default; a
    route opens itself to them with `ResidentAny` (docs/adr/0050)."""
    if claims.via == "email":
        raise HTTPException(403, NEEDS_PHONE)
    return claims.id


async def resident_any_dep(
    claims: Annotated[auth.ResidentClaims, Depends(caller_dep)],
) -> uuid.UUID:
    """Any participant session, also one opened with an emailed code: for looking and depositing."""
    return claims.id


async def operator_dep(who: Annotated[Who, Depends(operator_who)]) -> str:
    """Who is acting: an operator's email, or "token" for the shared token (docs/adr/0014)."""
    return who.name


def _raise(e: SessionError) -> None:
    raise HTTPException(e.status, {"code": e.code, "detail": e.detail}) from None


Resident = Annotated[uuid.UUID, Depends(resident_dep)]
ResidentAny = Annotated[uuid.UUID, Depends(resident_any_dep)]
Operator = Annotated[str, Depends(operator_dep)]
Service = Annotated[SessionService, Depends(service_dep)]
