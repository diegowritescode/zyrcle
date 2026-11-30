"""Participants sign in from a browser with an emailed code (docs/adr/0050).

One code does both jobs. If the address is an account's verified email, the code opens an email
session on that account: it can look and deposit, never move money or change the account, because
the browser does not hold the account's key. If no account uses the address, the browser's own key
signs in like a phone does (Sign-In with Ethereum), which creates the account, and the code proves
the address, which becomes its verified email.
"""

from typing import Any

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from . import auth
from .auth import utcnow
from .config import Settings
from .models import Resident
from .operator_auth import WRONG_CODE, email_or_422, issue_login_code, take_login_code
from .welcome import welcome_resident

router = APIRouter(prefix="/v1/auth/email", tags=["auth"])

AUDIENCE = "resident"


class EmailIn(BaseModel):
    email: str = Field(max_length=254)


class LoginIn(EmailIn):
    code: str = Field(min_length=6, max_length=12)
    # The browser key's Sign-In with Ethereum proof: required only when no account uses the email.
    message: str | None = Field(default=None, max_length=2000)
    signature: str | None = Field(default=None, max_length=200)


def _settings(request: Request) -> Settings:
    return request.app.state.settings


def _answer(token: str, resident: Resident, via: str, created: bool) -> dict[str, Any]:
    return {
        "token": token,
        "resident_id": str(resident.id),
        "address": resident.address,
        "owner": resident.owner_address,
        "email": resident.email,
        "via": via,
        "created": created,
    }


@router.post("/code", status_code=202)
async def request_code(body: EmailIn, request: Request) -> dict[str, Any]:
    """Email a code to any address: signing in and signing up start the same way."""
    settings = _settings(request)
    if not settings.email_enabled:
        raise HTTPException(
            503, {"code": "email_unavailable", "detail": "email is not configured on this server"}
        )
    email, now = email_or_422(body.email), utcnow()
    async with request.app.state.maker() as db:
        sent = await issue_login_code(
            db,
            settings,
            audience=AUDIENCE,
            email=email,
            send_to_this_address=True,
            subject="Tu código para entrar a Zyrcle",
            paragraphs=[
                "Escribe este código en Zyrcle para entrar:",
                "Vence en 10 minutos. Si no fuiste tú, ignora este correo.",
            ],
            now=now,
        )
        await db.commit()
    return sent


@router.post("")
async def login(body: LoginIn, request: Request) -> dict[str, Any]:
    settings = _settings(request)
    email, now = email_or_422(body.email), utcnow()
    async with request.app.state.maker() as db:
        account = await db.scalar(select(Resident).where(Resident.email == email))
        if account is None and not (body.message and body.signature):
            # Checked before the code is spent, so the browser can retry with its key.
            raise HTTPException(
                422,
                {"code": "signature_required", "detail": "a new account needs the browser's key"},
            )
        ok = await take_login_code(
            db, settings, audience=AUDIENCE, email=email, code=body.code, now=now
        )
        await db.commit()
        if not ok:
            raise HTTPException(401, WRONG_CODE)
        if account is not None:
            return _answer(auth.issue_email_token(settings, account, now), account, "email", False)

    # No account uses this email: the browser's key signs in, and the code proves the address.
    async with request.app.state.maker() as db:
        key = None
        try:
            key = auth.parse_siwe(body.message or "").address.lower()
            existed = await db.scalar(select(Resident.id).where(Resident.owner_address == key))
            signed = await auth.verify_siwe(
                db, settings, body.message or "", body.signature or "", now
            )
        except auth.KeyRetired as e:
            raise HTTPException(403, {"code": "key_retired", "detail": str(e)}) from None
        except auth.AuthError as e:
            raise HTTPException(401, str(e)) from None
        resident = await db.get(Resident, signed.id)
        first_email = resident.email is None
        resident.email, resident.email_verified_at = email, now
        if first_email:
            # Written with the email itself: if another account took the address first, the
            # rollback below drops the welcome too (docs/adr/0051).
            await welcome_resident(db, settings, resident, source="web", now=now)
        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()
            raise HTTPException(
                409, {"code": "email_taken", "detail": "another account uses that email"}
            ) from None
        await db.refresh(resident)
        return _answer(auth.issue_token(settings, resident, now), resident, "key", existed is None)
