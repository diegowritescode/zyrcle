"""Operator accounts and their sign-in by email code (docs/adr/0014).

`operator_dep` accepts an operator's session token, or the shared operator token that deploy
scripts, the seed and the tests use (an admin named "token"). Routes record `who` on everything an
operator does.
"""

import hashlib
import hmac
import secrets
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Annotated, Any, Literal

import jwt
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update

from .auth import utcnow
from .config import Settings
from .email_codes import mask_email, normalize_email
from .mail import CODE_TTL, enqueue_email, render_html
from .models import Operator as OperatorRow
from .models import OperatorCode
from .welcome import welcome_operator

router = APIRouter(prefix="/v1/operator", tags=["operators"])

RESEND_AFTER = timedelta(seconds=60)
CODES_PER_DAY = 10
MAX_ATTEMPTS = 5
DAY = timedelta(days=1)


@dataclass(frozen=True)
class Who:
    """The operator behind a request: their email (or "token" for the shared token) and role."""

    name: str
    role: str
    operator_id: uuid.UUID | None = None

    @property
    def admin(self) -> bool:
        return self.role == "admin"


def _bearer(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "missing bearer token")
    return authorization.removeprefix("Bearer ")


def issue_operator_token(settings: Settings, op: OperatorRow, now: datetime) -> str:
    claims = {
        "sub": str(op.id),
        "role": "operator",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.operator_jwt_ttl_minutes)).timestamp()),
    }
    return jwt.encode(claims, settings.jwt_secret, algorithm="HS256")


async def operator_who(
    request: Request, authorization: Annotated[str | None, Header()] = None
) -> Who:
    settings: Settings = request.app.state.settings
    token = _bearer(authorization)
    if secrets.compare_digest(token, settings.operator_token):
        return Who("token", "admin")
    try:
        claims = jwt.decode(
            token, settings.jwt_secret, algorithms=["HS256"], options={"require": ["exp", "sub"]}
        )
    except jwt.PyJWTError:
        raise HTTPException(401, "invalid operator token") from None
    if claims.get("role") != "operator":
        raise HTTPException(401, "invalid operator token")
    async with request.app.state.maker() as db:
        op = await db.get(OperatorRow, uuid.UUID(claims["sub"]))
    if op is None or not op.active:
        raise HTTPException(401, "this operator account is not active")
    return Who(op.email, op.role, op.id)


async def admin_who(who: Annotated[Who, Depends(operator_who)]) -> Who:
    if not who.admin:
        raise HTTPException(403, {"code": "forbidden", "detail": "only admins can do this"})
    return who


OperatorWho = Annotated[Who, Depends(operator_who)]
AdminWho = Annotated[Who, Depends(admin_who)]


def _hash(settings: Settings, audience: str, email: str, code: str) -> str:
    key = settings.jwt_secret.encode()
    return hmac.new(key, f"{audience}|{email}|{code}".encode(), hashlib.sha256).hexdigest()


def operator_view(op: OperatorRow) -> dict[str, Any]:
    return {
        "id": str(op.id),
        "email": op.email,
        "name": op.name,
        "role": op.role,
        "active": op.active,
        "last_login_at": op.last_login_at.isoformat() if op.last_login_at else None,
    }


class EmailIn(BaseModel):
    email: str = Field(max_length=254)


class LoginIn(EmailIn):
    code: str = Field(min_length=6, max_length=12)


class OperatorIn(BaseModel):
    email: str = Field(max_length=254)
    name: str = Field(min_length=1, max_length=200)
    role: Literal["admin", "operator"] = "operator"


class OperatorPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    role: Literal["admin", "operator"] | None = None
    active: bool | None = None


def email_or_422(raw: str) -> str:
    try:
        return normalize_email(raw)
    except Exception:
        raise HTTPException(
            422, {"code": "invalid_email", "detail": "that is not an email"}
        ) from None


async def issue_login_code(
    db,
    settings: Settings,
    *,
    audience: str,
    email: str,
    send_to_this_address: bool,
    subject: str,
    paragraphs: list[str],
    now: datetime,
) -> dict[str, Any]:
    """Store a fresh sign-in code for `email` and, when the address belongs to an active account,
    queue it by email. Limits and answer are the same either way (docs/adr/0014, 0048)."""
    recent = list(
        await db.scalars(
            select(OperatorCode.created_at)
            .where(
                OperatorCode.audience == audience,
                OperatorCode.email == email,
                OperatorCode.created_at > now - DAY,
            )
            .order_by(OperatorCode.created_at.desc())
        )
    )
    if recent and recent[0] > now - RESEND_AFTER:
        wait = int((recent[0] + RESEND_AFTER - now).total_seconds()) + 1
        raise HTTPException(
            429, {"code": "too_soon", "detail": f"wait {wait} seconds for another code"}
        )
    if len(recent) >= CODES_PER_DAY:
        raise HTTPException(429, {"code": "too_many_codes", "detail": "too many codes today"})
    await db.execute(
        update(OperatorCode)
        .where(
            OperatorCode.audience == audience,
            OperatorCode.email == email,
            OperatorCode.used_at.is_(None),
        )
        .values(used_at=now)
    )
    code = f"{secrets.randbelow(10**6):06d}"
    row = OperatorCode(
        id=uuid.uuid4(),
        audience=audience,
        email=email,
        code_hash=_hash(settings, audience, email, code),
        expires_at=now + CODE_TTL,
        created_at=now,
    )
    db.add(row)
    # With email off the code is never sent, so it is not written to the outbox either.
    if send_to_this_address and settings.email_enabled:
        await enqueue_email(
            db,
            to=email,
            kind=f"code_{audience}",
            dedupe_key=f"code_{audience}:{row.id}",
            subject=subject,
            text=f"{paragraphs[0]} {code}\n\n{paragraphs[1]}",
            html_body=render_html(subject, paragraphs, code),
            now=now,
        )
    return {
        "sent_to": mask_email(email),
        "expires_in_s": int(CODE_TTL.total_seconds()),
        "resend_in_s": int(RESEND_AFTER.total_seconds()),
    }


async def take_login_code(
    db, settings: Settings, *, audience: str, email: str, code: str, now: datetime
) -> bool:
    """Spend the newest live code for `email` if `code` is it. A wrong guess counts toward the
    limit and the caller commits either way."""
    row = await db.scalar(
        select(OperatorCode)
        .where(
            OperatorCode.audience == audience,
            OperatorCode.email == email,
            OperatorCode.used_at.is_(None),
            OperatorCode.expires_at > now,
        )
        .order_by(OperatorCode.created_at.desc())
        .limit(1)
        .with_for_update()
    )
    if row is None:
        return False
    if not hmac.compare_digest(row.code_hash, _hash(settings, audience, email, code.strip())):
        row.attempts += 1
        if row.attempts >= MAX_ATTEMPTS:
            row.used_at = now
        return False
    row.used_at = now
    return True


WRONG_CODE = {"code": "code_invalid", "detail": "wrong or expired code"}


@router.post("/login/code", status_code=202)
async def request_code(body: EmailIn, request: Request) -> dict[str, Any]:
    """Email a sign-in code. Answers the same whether or not the address is an operator's."""
    settings: Settings = request.app.state.settings
    email, now = email_or_422(body.email), utcnow()
    async with request.app.state.maker() as db:
        op = await db.scalar(select(OperatorRow).where(OperatorRow.email == email))
        sent = await issue_login_code(
            db,
            settings,
            audience="operator",
            email=email,
            send_to_this_address=op is not None and op.active,
            subject="Tu código para entrar a la consola de Zyrcle",
            paragraphs=[
                "Escribe este código en la consola de operación:",
                "Vence en 10 minutos. Si no fuiste tú, ignora este correo.",
            ],
            now=now,
        )
        await db.commit()
    return sent


@router.post("/login")
async def login(body: LoginIn, request: Request) -> dict[str, Any]:
    settings: Settings = request.app.state.settings
    email, now = email_or_422(body.email), utcnow()
    async with request.app.state.maker() as db:
        ok = await take_login_code(
            db, settings, audience="operator", email=email, code=body.code, now=now
        )
        op = await db.scalar(select(OperatorRow).where(OperatorRow.email == email)) if ok else None
        if op is None or not op.active:
            await db.commit()
            raise HTTPException(401, WRONG_CODE)
        op.last_login_at = now
        await db.commit()
        return {"token": issue_operator_token(settings, op, now), "operator": operator_view(op)}


@router.get("/me")
async def me(who: OperatorWho) -> dict[str, Any]:
    return {
        "name": who.name,
        "role": who.role,
        "id": str(who.operator_id) if who.operator_id else None,
    }


@router.get("/operators")
async def list_operators(_: AdminWho, request: Request) -> list[dict[str, Any]]:
    async with request.app.state.maker() as db:
        return [
            operator_view(o)
            for o in await db.scalars(select(OperatorRow).order_by(OperatorRow.created_at))
        ]


@router.post("/operators", status_code=201)
async def add_operator(body: OperatorIn, _: AdminWho, request: Request) -> dict[str, Any]:
    email = email_or_422(body.email)
    async with request.app.state.maker() as db:
        taken = await db.scalar(
            select(func.count()).select_from(OperatorRow).where(OperatorRow.email == email)
        )
        if taken:
            raise HTTPException(409, {"code": "conflict", "detail": "that email is an operator"})
        op = OperatorRow(id=uuid.uuid4(), email=email, name=body.name, role=body.role, active=True)
        db.add(op)
        # They learn the console exists, and how to get in (docs/adr/0051).
        notified = await welcome_operator(db, request.app.state.settings, op, now=utcnow())
        await db.commit()
        return {**operator_view(op), "notified": notified}


@router.patch("/operators/{operator_id}")
async def update_operator(
    operator_id: uuid.UUID, body: OperatorPatch, who: AdminWho, request: Request
) -> dict[str, Any]:
    async with request.app.state.maker() as db:
        op = await db.get(OperatorRow, operator_id, with_for_update=True)
        if op is None:
            raise HTTPException(404, {"code": "not_found", "detail": "unknown operator"})
        if op.id == who.operator_id and (body.active is False or body.role == "operator"):
            raise HTTPException(
                409, {"code": "conflict", "detail": "you cannot demote or deactivate yourself"}
            )
        if body.name is not None:
            op.name = body.name
        if body.role is not None:
            op.role = body.role
        notified: list[str] = []
        if body.active is not None:
            if body.active and not op.active:
                notified = await welcome_operator(db, request.app.state.settings, op, now=utcnow())
            op.active = body.active
        await db.commit()
        return {**operator_view(op), "notified": notified}
