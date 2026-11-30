"""The collection center portal (docs/adr/0048).

A center's staff sign in by email code, see the sealed bags of the sites that sell to their center
(code and material only, never Zyrcle's weight), and register a purchase: the ticket number and
date, a photo of the ticket and, per bag, the weight on their scale and the pesos paid. It stays a
draft until an operator accepts it, which records the sale exactly as the console does, or rejects
it with a reason the center sees.
"""

import base64
import binascii
import hashlib
import secrets
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Annotated, Any, Literal
from zoneinfo import ZoneInfo

import jwt
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import and_, exists, or_, select

from .auth import utcnow
from .config import Settings
from .deps import Operator
from .models import (
    Bag,
    CenterPurchase,
    CenterUser,
    Collection,
    CollectionCenter,
    CollectionFill,
    Container,
    Sale,
    Site,
    TicketScan,
)
from .operator_auth import (
    WRONG_CODE,
    EmailIn,
    LoginIn,
    email_or_422,
    issue_login_code,
    take_login_code,
)
from .sale_routes import LineIn, SaleIn, bag_codes, create_sale, sale_view
from .ticket_routes import MAX_IMAGE_BYTES
from .welcome import welcome_center_user

router = APIRouter(prefix="/v1/center", tags=["center portal"])
operator_router = APIRouter(prefix="/v1/operator", tags=["center portal"])

AUDIENCE = "center"
OPEN_LIMIT = 100


# ---------------------------------------------------------------------------------------- sessions


@dataclass(frozen=True)
class CenterWho:
    user_id: uuid.UUID
    email: str
    name: str
    center_id: uuid.UUID
    center_name: str


def issue_center_token(settings: Settings, user: CenterUser, now: datetime) -> str:
    claims = {
        "sub": str(user.id),
        "role": "center",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.operator_jwt_ttl_minutes)).timestamp()),
    }
    return jwt.encode(claims, settings.jwt_secret, algorithm="HS256")


async def center_who(
    request: Request, authorization: Annotated[str | None, Header()] = None
) -> CenterWho:
    """The center staff member behind a request. Checked against the account every time, so
    deactivating them (or their center) ends the session at once."""
    settings: Settings = request.app.state.settings
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "missing bearer token")
    token = authorization.removeprefix("Bearer ")
    if secrets.compare_digest(token, settings.operator_token):
        raise HTTPException(401, "invalid center token")
    try:
        claims = jwt.decode(
            token, settings.jwt_secret, algorithms=["HS256"], options={"require": ["exp", "sub"]}
        )
    except jwt.PyJWTError:
        raise HTTPException(401, "invalid center token") from None
    if claims.get("role") != "center":
        raise HTTPException(401, "invalid center token")
    async with request.app.state.maker() as db:
        row = (
            await db.execute(
                select(CenterUser, CollectionCenter)
                .join(CollectionCenter, CollectionCenter.id == CenterUser.center_id)
                .where(CenterUser.id == uuid.UUID(claims["sub"]))
            )
        ).first()
    if row is None or not row[0].active or not row[1].active:
        raise HTTPException(401, "this account is not active")
    user, center = row
    return CenterWho(user.id, user.email, user.name, center.id, center.name)


Center = Annotated[CenterWho, Depends(center_who)]


def user_view(u: CenterUser) -> dict[str, Any]:
    return {
        "id": str(u.id),
        "center_id": str(u.center_id),
        "email": u.email,
        "name": u.name,
        "active": u.active,
        "added_by": u.added_by,
        "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
        "created_at": u.created_at.isoformat(),
    }


@router.post("/login/code", status_code=202)
async def request_code(body: EmailIn, request: Request) -> dict[str, Any]:
    """Email a sign-in code. Answers the same whether or not the address is a center's."""
    settings: Settings = request.app.state.settings
    email, now = email_or_422(body.email), utcnow()
    async with request.app.state.maker() as db:
        user = await db.scalar(select(CenterUser).where(CenterUser.email == email))
        center = await db.get(CollectionCenter, user.center_id) if user else None
        sent = await issue_login_code(
            db,
            settings,
            audience=AUDIENCE,
            email=email,
            send_to_this_address=bool(user and user.active and center and center.active),
            subject="Tu código para el portal de centros de acopio de Zyrcle",
            paragraphs=[
                "Escribe este código en el portal de Zyrcle para registrar tus compras:",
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
            db, settings, audience=AUDIENCE, email=email, code=body.code, now=now
        )
        user = await db.scalar(select(CenterUser).where(CenterUser.email == email)) if ok else None
        center = await db.get(CollectionCenter, user.center_id) if user else None
        if user is None or not user.active or center is None or not center.active:
            await db.commit()
            raise HTTPException(401, WRONG_CODE)
        user.last_login_at = now
        await db.commit()
        return {"token": issue_center_token(settings, user, now), "user": user_view(user)}


@router.get("/me")
async def me(who: Center) -> dict[str, Any]:
    return {
        "name": who.name,
        "email": who.email,
        "center": {"id": str(who.center_id), "name": who.center_name},
    }


# ------------------------------------------------------------------------------------------- bags


def eligible_bags(center_id: uuid.UUID):
    """Sealed bags whose every fill came from a site that sells to this center (docs/adr/0037),
    and that no open draft has claimed yet."""
    fills = (
        select(CollectionFill.id)
        .join(Collection, Collection.id == CollectionFill.collection_id)
        .join(Container, Container.id == Collection.container_id)
        .join(Site, Site.id == Container.site_id)
        .where(CollectionFill.bag_id == Bag.id)
    )
    other_center = fills.where(or_(Site.center_id.is_(None), Site.center_id != center_id))
    return select(Bag).where(and_(Bag.status == "sealed", exists(fills), ~exists(other_center)))


async def claimed_codes(db) -> set[str]:
    """Bag codes in open drafts, of any center: a handful of drafts at most, read whole."""
    q = select(CenterPurchase.lines).where(CenterPurchase.status == "draft")
    return {line["bag"] for lines in await db.scalars(q) for line in lines}


@router.get("/bags")
async def list_bags(who: Center, request: Request) -> list[dict[str, Any]]:
    """What the center can buy: code and material only, so its scale stays an independent check."""
    async with request.app.state.maker() as db:
        taken = await claimed_codes(db)
        bags = await db.scalars(eligible_bags(who.center_id).order_by(Bag.sealed_at, Bag.code))
        return [
            {
                "code": b.code,
                "material": b.material,
                "sealed_at": b.sealed_at.isoformat() if b.sealed_at else None,
            }
            for b in bags
            if b.code not in taken
        ]


# -------------------------------------------------------------------------------------- purchases


class PhotoIn(BaseModel):
    image_base64: str = Field(min_length=1, max_length=8_000_000)
    media_type: Literal["image/jpeg", "image/png", "image/webp"]


class PurchaseIn(BaseModel):
    ticket_ref: str = Field(min_length=1, max_length=100)
    bought_on: date
    lines: list[LineIn] = Field(min_length=1, max_length=100)
    photo: PhotoIn


class RejectIn(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


async def purchase_view(db, p: CenterPurchase, *, for_operator: bool = False) -> dict[str, Any]:
    sale = await db.get(Sale, p.sale_id) if p.sale_id else None
    view: dict[str, Any] = {
        "id": str(p.id),
        "center_id": str(p.center_id),
        "submitted_by": p.submitted_by,
        "ticket_ref": p.ticket_ref,
        "bought_on": p.bought_on.isoformat(),
        "lines": p.lines,
        "total_cop": p.total_cop,
        "status": p.status,
        # draft | rejected | accepted, then paid once the bank match is confirmed
        "stage": "paid" if sale is not None and sale.status == "confirmed" else p.status,
        "reason": p.reason,
        "reviewed_at": p.reviewed_at.isoformat() if p.reviewed_at else None,
        "paid_at": sale.confirmed_at.isoformat() if sale and sale.confirmed_at else None,
        "created_at": p.created_at.isoformat(),
    }
    if for_operator:
        center = await db.get(CollectionCenter, p.center_id)
        bags = {
            b.code: b
            for b in await db.scalars(select(Bag).where(Bag.code.in_([x["bag"] for x in p.lines])))
        }
        view["center_name"] = center.name if center else None
        view["ticket_scan_id"] = str(p.ticket_scan_id)
        view["reviewed_by"] = p.reviewed_by
        view["sale_id"] = str(p.sale_id) if p.sale_id else None
        view["lines"] = [
            {
                **line,
                "material": bags[line["bag"]].material if line["bag"] in bags else None,
                "bag_g": bags[line["bag"]].grams if line["bag"] in bags else None,
                "bag_status": bags[line["bag"]].status if line["bag"] in bags else None,
            }
            for line in p.lines
        ]
    return view


@router.post("/purchases", status_code=201)
async def submit_purchase(body: PurchaseIn, who: Center, request: Request) -> dict[str, Any]:
    """Register a purchase as a draft. Every bag must be one the center can buy (`/bags`), and
    not in another open draft; the photo is required evidence and is kept, not read."""
    codes = bag_codes(body.lines)
    try:
        image = base64.b64decode(body.photo.image_base64, validate=True)
    except binascii.Error:
        raise HTTPException(422, {"code": "invalid", "detail": "the photo is not base64"}) from None
    if len(image) > MAX_IMAGE_BYTES:
        raise HTTPException(413, {"code": "invalid", "detail": "the photo is over 5 MB"})
    now = utcnow()
    async with request.app.state.maker() as db:
        # One draft at a time touches the claimed bags (docs/adr/0048): lock the center's row.
        await db.get(CollectionCenter, who.center_id, with_for_update=True)
        allowed = {
            b.code
            for b in await db.scalars(eligible_bags(who.center_id).where(Bag.code.in_(codes)))
        }
        taken = await claimed_codes(db)
        for code in codes:
            if code not in allowed:
                raise HTTPException(
                    409,
                    {"code": "conflict", "detail": f"bag {code} is not one this center can buy"},
                )
            if code in taken:
                raise HTTPException(
                    409, {"code": "conflict", "detail": f"bag {code} is already in a purchase"}
                )
        scan = TicketScan(
            id=uuid.uuid4(),
            image=image,
            media_type=body.photo.media_type,
            image_sha256=hashlib.sha256(image).hexdigest(),
            status="kept",
            created_by=who.email,
            created_at=now,
        )
        db.add(scan)
        await db.flush()  # the purchase points at the photo
        purchase = CenterPurchase(
            id=uuid.uuid4(),
            center_id=who.center_id,
            submitted_by=who.email,
            ticket_ref=body.ticket_ref,
            bought_on=body.bought_on,
            lines=[
                {"bag": code, "buyer_g": line.buyer_g, "amount_cop": line.amount_cop}
                for code, line in zip(codes, body.lines, strict=True)
            ],
            total_cop=sum(line.amount_cop for line in body.lines),
            ticket_scan_id=scan.id,
            status="draft",
            created_at=now,
        )
        db.add(purchase)
        await db.commit()
        return await purchase_view(db, purchase)


@router.get("/purchases")
async def my_purchases(who: Center, request: Request) -> list[dict[str, Any]]:
    async with request.app.state.maker() as db:
        rows = await db.scalars(
            select(CenterPurchase)
            .where(CenterPurchase.center_id == who.center_id)
            .order_by(CenterPurchase.created_at.desc())
            .limit(OPEN_LIMIT)
        )
        return [await purchase_view(db, p) for p in rows]


@router.get("/purchases/{purchase_id}")
async def my_purchase(purchase_id: uuid.UUID, who: Center, request: Request) -> dict[str, Any]:
    async with request.app.state.maker() as db:
        p = await db.get(CenterPurchase, purchase_id)
        if p is None or p.center_id != who.center_id:
            raise HTTPException(404, {"code": "not_found", "detail": "unknown purchase"})
        return await purchase_view(db, p)


# ------------------------------------------------------------------------------- operator side


class CenterUserIn(BaseModel):
    email: str = Field(max_length=254)
    name: str = Field(min_length=1, max_length=200)


class CenterUserPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    active: bool | None = None


@operator_router.get("/centers/{center_id}/users")
async def list_center_users(
    center_id: uuid.UUID, _: Operator, request: Request
) -> list[dict[str, Any]]:
    async with request.app.state.maker() as db:
        rows = await db.scalars(
            select(CenterUser).where(CenterUser.center_id == center_id).order_by(CenterUser.name)
        )
        return [user_view(u) for u in rows]


@operator_router.post("/centers/{center_id}/users", status_code=201)
async def add_center_user(
    center_id: uuid.UUID, body: CenterUserIn, operator: Operator, request: Request
) -> dict[str, Any]:
    email = email_or_422(body.email)
    async with request.app.state.maker() as db:
        center = await db.get(CollectionCenter, center_id)
        if center is None:
            raise HTTPException(404, {"code": "not_found", "detail": "unknown collection center"})
        if await db.scalar(select(CenterUser.id).where(CenterUser.email == email)):
            raise HTTPException(
                409, {"code": "conflict", "detail": "that email already has a center account"}
            )
        user = CenterUser(
            id=uuid.uuid4(),
            center_id=center_id,
            email=email,
            name=body.name,
            active=True,
            added_by=operator,
            created_at=utcnow(),
        )
        db.add(user)
        # They learn the portal exists, and how to get in (docs/adr/0051).
        notified = await welcome_center_user(
            db, request.app.state.settings, user, center_name=center.name, now=utcnow()
        )
        await db.commit()
        return {**user_view(user), "notified": notified}


@operator_router.patch("/center-users/{user_id}")
async def update_center_user(
    user_id: uuid.UUID, body: CenterUserPatch, _: Operator, request: Request
) -> dict[str, Any]:
    async with request.app.state.maker() as db:
        user = await db.get(CenterUser, user_id, with_for_update=True)
        if user is None:
            raise HTTPException(404, {"code": "not_found", "detail": "unknown center account"})
        if body.name is not None:
            user.name = body.name
        notified: list[str] = []
        if body.active is not None:
            if body.active and not user.active:
                center = await db.get(CollectionCenter, user.center_id)
                notified = await welcome_center_user(
                    db,
                    request.app.state.settings,
                    user,
                    center_name=center.name if center else "tu centro de acopio",
                    now=utcnow(),
                )
            user.active = body.active
        await db.commit()
        return {**user_view(user), "notified": notified}


@operator_router.get("/purchases")
async def list_purchases(
    _: Operator, request: Request, status: Literal["draft", "accepted", "rejected"] | None = None
) -> list[dict[str, Any]]:
    async with request.app.state.maker() as db:
        q = select(CenterPurchase).order_by(CenterPurchase.created_at.desc()).limit(OPEN_LIMIT)
        if status is not None:
            q = q.where(CenterPurchase.status == status)
        return [await purchase_view(db, p, for_operator=True) for p in await db.scalars(q)]


@operator_router.get("/purchases/{purchase_id}")
async def get_purchase(purchase_id: uuid.UUID, _: Operator, request: Request) -> dict[str, Any]:
    async with request.app.state.maker() as db:
        p = await db.get(CenterPurchase, purchase_id)
        if p is None:
            raise HTTPException(404, {"code": "not_found", "detail": "unknown purchase"})
        return await purchase_view(db, p, for_operator=True)


async def _draft(db, purchase_id: uuid.UUID) -> CenterPurchase:
    p = await db.get(CenterPurchase, purchase_id, with_for_update=True)
    if p is None:
        raise HTTPException(404, {"code": "not_found", "detail": "unknown purchase"})
    if p.status != "draft":
        raise HTTPException(409, {"code": "conflict", "detail": f"this purchase is {p.status}"})
    return p


@operator_router.post("/purchases/{purchase_id}/accept")
async def accept_purchase(
    purchase_id: uuid.UUID, operator: Operator, request: Request
) -> dict[str, Any]:
    """Record the center's purchase as a sale, as the console's form would (docs/adr/0013). The
    bank match then follows as usual."""
    tz = ZoneInfo(request.app.state.settings.timezone)
    now = utcnow()
    async with request.app.state.maker() as db:
        p = await _draft(db, purchase_id)
        center = await db.get(CollectionCenter, p.center_id)
        body = SaleIn(
            buyer=center.name,
            center_id=center.id,
            ticket_scan_id=p.ticket_scan_id,
            ticket_ref=p.ticket_ref,
            sold_on=p.bought_on,
            lines=[LineIn(**line) for line in p.lines],
        )
        sale = await create_sale(db, body, operator, tz, now)
        p.status, p.sale_id = "accepted", sale.id
        p.reviewed_by, p.reviewed_at = operator, now
        await db.commit()
        return {
            "purchase": await purchase_view(db, p, for_operator=True),
            "sale": await sale_view(db, sale),
        }


@operator_router.post("/purchases/{purchase_id}/reject")
async def reject_purchase(
    purchase_id: uuid.UUID, body: RejectIn, operator: Operator, request: Request
) -> dict[str, Any]:
    """Send the draft back with a reason the center sees; its bags are free again."""
    async with request.app.state.maker() as db:
        p = await _draft(db, purchase_id)
        p.status, p.reason = "rejected", body.reason.strip()
        p.reviewed_by, p.reviewed_at = operator, utcnow()
        await db.commit()
        return await purchase_view(db, p, for_operator=True)
