"""Asking for a part (docs/adr/0052): participants ask to collect or to sell from the app;
institutions and collection centers ask from the web, without an account. A person approves or
rejects each request in the console, and approving gives the part with what the request said.

Also the bank accounts Zyrcle transfers to (bank_vault.py): the console shows which account it is,
and the whole number only on purpose, recorded.
"""

import re
import uuid
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Path, Request
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from . import bank_vault
from .auth import utcnow
from .bank_vault import BankIn, VaultError
from .collection_routes import grant_collector
from .deps import Operator, Resident
from .models import (
    CenterUser,
    CollectionCenter,
    Collector,
    Host,
    Merchant,
    RoleRequest,
    Site,
)
from .models import Resident as ResidentRow
from .operator_auth import email_or_422
from .payment_routes import MerchantFields, grant_merchant
from .welcome import (
    confirm_request_received,
    tell_admins_new_request,
    tell_request_rejected,
    welcome_center_user,
    welcome_report_recipients,
)

router = APIRouter(prefix="/v1", tags=["requests"])

PHONE = r"^\+?[0-9 ()-]{7,40}$"


def _clean(value: str | None) -> str | None:
    return " ".join((value or "").split()) or None


def _phone(value: str) -> str:
    return re.sub(r"[^0-9+]", "", value)


# ------------------------------------------------------------------------------------------ views


def request_view(r: RoleRequest) -> dict[str, Any]:
    """What the person who asked sees: never who reviewed it."""
    return {
        "id": str(r.id),
        "kind": r.kind,
        "status": r.status,
        "note": r.note,
        "created_at": r.created_at.isoformat(),
        "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
    }


async def operator_view(db, r: RoleRequest) -> dict[str, Any]:
    account = None
    if r.resident_id is not None:
        resident = await db.get(ResidentRow, r.resident_id)
        if resident is not None:
            account = {
                "resident_id": str(resident.id),
                "address": resident.address,
                "email": resident.email,
            }
    host_name = None
    host_id = r.details.get("host_id")
    if host_id:
        host = await db.get(Host, uuid.UUID(host_id))
        host_name = host.name if host else None
    return {
        **request_view(r),
        "name": r.name,
        "email": r.email,
        "phone": r.phone,
        "details": r.details,
        "host_name": host_name,
        "account": account,
        "bank": bank_vault.view(await bank_vault.get(db, "request", r.id)),
        "reviewed_by": r.reviewed_by,
        "result_ref": r.result_ref,
    }


# ------------------------------------------------------------------------------- form options


@router.get("/requests/options")
async def request_options(request: Request) -> dict[str, Any]:
    """Public: what the request forms need. Whether the server takes bank accounts, and the
    institutions with their campuses, to say where someone wants to collect or sell."""
    async with request.app.state.maker() as db:
        hosts = list(await db.scalars(select(Host).order_by(Host.name)))
        sites = list(await db.scalars(select(Site).order_by(Site.name)))
    return {
        "bank": request.app.state.settings.bank_enabled,
        "hosts": [
            {
                "id": str(h.id),
                "name": h.name,
                "sites": [{"id": str(s.id), "name": s.name} for s in sites if s.host_id == h.id],
            }
            for h in hosts
        ],
    }


def _bank_rules(request: Request, bank: BankIn | None, needed: bool) -> None:
    enabled = request.app.state.settings.bank_enabled
    if bank is not None and not enabled:
        raise HTTPException(
            422, {"code": "bank_not_taken", "detail": "this server does not take bank accounts"}
        )
    if needed and enabled and bank is None:
        raise HTTPException(422, {"code": "bank_needed", "detail": "the bank account is needed"})


async def _store_bank(request: Request, db, r: RoleRequest, bank: BankIn | None) -> None:
    if bank is None:
        return
    await bank_vault.store(
        db, request.app.state.settings.bank_key, "request", r.id, bank, who=None, now=utcnow()
    )


# ------------------------------------------------------------------------- from the app


class AppRequestIn(BaseModel):
    kind: Literal["collector", "merchant"]
    name: str = Field(min_length=2, max_length=200, description="the person's name")
    phone: str = Field(pattern=PHONE)
    # The institution they want to collect for (optional), or where the store is (required).
    host_id: uuid.UUID | None = None
    store_name: str | None = Field(default=None, max_length=200)
    nit: str | None = Field(default=None, max_length=32)
    site_id: uuid.UUID | None = None
    place: str | None = Field(default=None, max_length=200)
    hours: str | None = Field(default=None, max_length=120)
    offer: str | None = Field(default=None, max_length=300)
    bank: BankIn | None = None

    @model_validator(mode="after")
    def _store(self) -> "AppRequestIn":
        if self.kind == "merchant":
            if not _clean(self.store_name) or not _clean(self.nit) or self.host_id is None:
                raise ValueError("a store needs its name, its NIT and its campus")
            if len(_clean(self.nit) or "") < 3:
                raise ValueError("the NIT is too short")
        return self


@router.get("/me/requests")
async def my_requests(resident: Resident, request: Request) -> list[dict[str, Any]]:
    async with request.app.state.maker() as db:
        rows = await db.scalars(
            select(RoleRequest)
            .where(RoleRequest.resident_id == resident)
            .order_by(RoleRequest.created_at.desc())
            .limit(10)
        )
        return [request_view(r) for r in rows]


@router.post("/me/requests", status_code=201)
async def ask_from_app(body: AppRequestIn, resident: Resident, request: Request) -> dict[str, Any]:
    """Ask to collect or to sell. Needs the phone's key: the part is given to this account."""
    _bank_rules(request, body.bank, needed=body.kind == "merchant")
    async with request.app.state.maker() as db:
        role = Collector if body.kind == "collector" else Merchant
        current = await db.get(role, resident)
        if current is not None and current.active:
            raise HTTPException(409, {"code": "has_part", "detail": "you already have this part"})
        if body.host_id is not None and await db.get(Host, body.host_id) is None:
            raise HTTPException(404, {"code": "not_found", "detail": "unknown host"})
        if body.site_id is not None:
            site = await db.get(Site, body.site_id)
            if site is None or site.host_id != body.host_id:
                raise HTTPException(
                    422, {"code": "invalid", "detail": "the site must belong to that institution"}
                )
        details: dict[str, Any] = {"host_id": str(body.host_id) if body.host_id else None}
        if body.kind == "merchant":
            details |= {
                "store_name": _clean(body.store_name),
                "nit": _clean(body.nit),
                "site_id": str(body.site_id) if body.site_id else None,
                "place": _clean(body.place),
                "hours": _clean(body.hours),
                "offer": _clean(body.offer),
            }
        now = utcnow()
        r = RoleRequest(
            id=uuid.uuid4(),
            kind=body.kind,
            status="pending",
            resident_id=resident,
            name=_clean(body.name),
            phone=_phone(body.phone),
            details=details,
            created_at=now,
        )
        db.add(r)
        try:
            await db.flush()
        except IntegrityError:
            raise HTTPException(
                409, {"code": "request_pending", "detail": "you already have a pending request"}
            ) from None
        await _store_bank(request, db, r, body.bank)
        await tell_admins_new_request(db, request.app.state.settings, kind=r.kind, now=now)
        await db.commit()
        return request_view(r)


# ------------------------------------------------------------------------- from the web


class WebRequestIn(BaseModel):
    kind: Literal["host", "center"]
    name: str = Field(min_length=2, max_length=200, description="the contact's name")
    email: str = Field(max_length=254)
    phone: str = Field(pattern=PHONE)
    org_name: str = Field(min_length=2, max_length=200, description="the institution or center")
    host_kind: Literal["university", "residential", "business", "public"] | None = None
    campuses: str | None = Field(default=None, max_length=1000)
    tax_id: str | None = Field(default=None, max_length=32)
    address: str | None = Field(default=None, max_length=300)
    payout_mode: Literal["transfer", "account"] = "transfer"
    note: str | None = Field(default=None, max_length=1000)
    bank: BankIn | None = None

    @model_validator(mode="after")
    def _host(self) -> "WebRequestIn":
        if self.kind == "host" and self.host_kind is None:
            raise ValueError("say what kind of institution it is")
        return self


@router.post("/requests", status_code=201)
async def ask_from_web(body: WebRequestIn, request: Request) -> dict[str, Any]:
    """Public: an institution asks to host containers, or a collection center to buy Zyrcle's
    material. Limited like the emailed codes; a person reviews every one."""
    email = email_or_422(body.email)
    _bank_rules(request, body.bank, needed=body.kind == "host" and body.payout_mode == "transfer")
    details: dict[str, Any] = {
        "org_name": _clean(body.org_name),
        "tax_id": _clean(body.tax_id),
        "address": _clean(body.address),
        "note": _clean(body.note),
    }
    if body.kind == "host":
        details |= {
            "host_kind": body.host_kind,
            "campuses": _clean(body.campuses),
            "payout_mode": body.payout_mode,
        }
    now = utcnow()
    async with request.app.state.maker() as db:
        r = RoleRequest(
            id=uuid.uuid4(),
            kind=body.kind,
            status="pending",
            name=_clean(body.name),
            email=email,
            phone=_phone(body.phone),
            details=details,
            created_at=now,
        )
        db.add(r)
        try:
            await db.flush()
        except IntegrityError:
            raise HTTPException(
                409,
                {
                    "code": "request_pending",
                    "detail": "that email already has a pending request",
                },
            ) from None
        await _store_bank(request, db, r, body.bank)
        settings = request.app.state.settings
        await confirm_request_received(
            db, settings, request_id=r.id, kind=r.kind, to=email, now=now
        )
        await tell_admins_new_request(db, settings, kind=r.kind, now=now)
        await db.commit()
        return request_view(r)


# ------------------------------------------------------------------------- the console


@router.get("/operator/requests")
async def list_requests(
    _: Operator,
    request: Request,
    status: Literal["pending", "approved", "rejected"] | None = None,
) -> list[dict[str, Any]]:
    """The last 100 requests, newest first; pending ones first of all."""
    async with request.app.state.maker() as db:
        query = select(RoleRequest).order_by(
            (RoleRequest.status != "pending"), RoleRequest.created_at.desc()
        )
        if status is not None:
            query = query.where(RoleRequest.status == status)
        rows = list(await db.scalars(query.limit(100)))
        return [await operator_view(db, r) for r in rows]


@router.get("/operator/requests/pending-count")
async def pending_count(_: Operator, request: Request) -> dict[str, int]:
    async with request.app.state.maker() as db:
        n = await db.scalar(
            select(func.count()).select_from(RoleRequest).where(RoleRequest.status == "pending")
        )
        return {"pending": n or 0}


class ApproveIn(BaseModel):
    """What the request said can be corrected before approving. Absent fields keep it."""

    name: str | None = Field(default=None, min_length=1, max_length=200)
    host_id: uuid.UUID | None = None
    nit: str | None = Field(default=None, min_length=3, max_length=32)
    site_id: uuid.UUID | None = None
    place: str | None = Field(default=None, max_length=200)
    hours: str | None = Field(default=None, max_length=120)
    offer: str | None = Field(default=None, max_length=300)
    host_kind: Literal["university", "residential", "business", "public"] | None = None
    payout_mode: Literal["transfer", "account"] | None = None
    # An institution receives the monthly certificate at the request's email (docs/adr/0046).
    monthly_report: bool = True


class RejectIn(BaseModel):
    note: str = Field(min_length=3, max_length=1000, description="shown to the person")


async def _pending(db, request_id: uuid.UUID) -> RoleRequest:
    r = await db.get(RoleRequest, request_id, with_for_update=True)
    if r is None:
        raise HTTPException(404, {"code": "not_found", "detail": "unknown request"})
    if r.status != "pending":
        raise HTTPException(
            409, {"code": "request_reviewed", "detail": f"this request is {r.status}"}
        )
    return r


def _uuid(value: str | None) -> uuid.UUID | None:
    return uuid.UUID(value) if value else None


async def _move_bank(request: Request, db, r: RoleRequest, kind: str, owner: uuid.UUID, who: str):
    key = request.app.state.settings.bank_key
    if await bank_vault.get(db, "request", r.id) is None:
        return
    if not key:
        raise HTTPException(
            503, {"code": "no_bank_key", "detail": "the bank key is not configured"}
        )
    try:
        await bank_vault.move(db, key, "request", r.id, kind, owner, who=who, now=utcnow())
    except VaultError as e:
        raise HTTPException(503, {"code": "bank_unreadable", "detail": str(e)}) from None


@router.post("/operator/requests/{request_id}/approve")
async def approve(
    request_id: uuid.UUID, body: ApproveIn, operator: Operator, request: Request
) -> dict[str, Any]:
    """Give the part, with what the request said and the operator's corrections. The person gets
    the welcome of docs/adr/0051, as when the operator gives a part by hand."""
    settings = request.app.state.settings
    set_ = body.model_fields_set
    async with request.app.state.maker() as db:
        r = await _pending(db, request_id)
        d = r.details
        notified: list[str] = []
        if r.kind in ("collector", "merchant"):
            resident = await db.get(ResidentRow, r.resident_id)
            assert resident is not None
            host_id = body.host_id if "host_id" in set_ else _uuid(d.get("host_id"))
            if r.kind == "collector":
                _, notified = await grant_collector(
                    db, settings, resident, name=body.name or r.name, host_id=host_id, active=True
                )
            else:
                fields = MerchantFields(
                    name=body.name or d.get("store_name") or r.name,
                    nit=body.nit or d.get("nit") or "",
                    host_id=host_id,
                    site_id=body.site_id if "site_id" in set_ else _uuid(d.get("site_id")),
                    place=body.place if "place" in set_ else d.get("place"),
                    hours=body.hours if "hours" in set_ else d.get("hours"),
                    offer=body.offer if "offer" in set_ else d.get("offer"),
                )
                _, notified = await grant_merchant(db, settings, resident, fields)
                await _move_bank(request, db, r, "merchant", resident.id, operator)
            r.result_ref = str(resident.id)
        elif r.kind == "host":
            assert r.email is not None
            host = Host(
                id=uuid.uuid4(),
                name=body.name or d.get("org_name") or r.name,
                kind=body.host_kind or d.get("host_kind") or "university",
                payout_mode=body.payout_mode or d.get("payout_mode") or "transfer",
                monthly_report=body.monthly_report,
                report_emails=[r.email],
                created_at=utcnow(),
            )
            db.add(host)
            await db.flush()
            await _move_bank(request, db, r, "host", host.id, operator)
            if host.monthly_report:
                told = await welcome_report_recipients(db, settings, host, [r.email], now=utcnow())
                notified = ["email"] if told else []
            r.result_ref = str(host.id)
        else:
            assert r.email is not None
            center = CollectionCenter(
                id=uuid.uuid4(),
                name=body.name or d.get("org_name") or r.name,
                tax_id=d.get("tax_id"),
                address=d.get("address"),
                contact=f"{r.name}, {r.phone}" if r.phone else r.name,
            )
            db.add(center)
            if await db.scalar(select(CenterUser.id).where(CenterUser.email == r.email)):
                raise HTTPException(
                    409,
                    {
                        "code": "center_email_taken",
                        "detail": "that email already has a center account",
                    },
                )
            try:
                await db.flush()
            except IntegrityError:
                raise HTTPException(
                    409, {"code": "center_name_taken", "detail": "a center with that name exists"}
                ) from None
            user = CenterUser(
                id=uuid.uuid4(),
                center_id=center.id,
                email=r.email,
                name=r.name,
                active=True,
                added_by=operator,
                created_at=utcnow(),
            )
            db.add(user)
            notified = await welcome_center_user(
                db, settings, user, center_name=center.name, now=utcnow()
            )
            r.result_ref = str(center.id)
        r.status, r.reviewed_by, r.reviewed_at = "approved", operator, utcnow()
        await db.commit()
        return {"request": await operator_view(db, r), "notified": notified}


@router.post("/operator/requests/{request_id}/reject")
async def reject(
    request_id: uuid.UUID, body: RejectIn, operator: Operator, request: Request
) -> dict[str, Any]:
    """Say no, and why: the person reads the note. Their bank account, if they gave one, is
    deleted: nobody is paid on a rejected request."""
    async with request.app.state.maker() as db:
        r = await _pending(db, request_id)
        to = r.email
        if r.resident_id is not None:
            resident = await db.get(ResidentRow, r.resident_id)
            to = resident.email if resident else None
        r.status, r.reviewed_by, r.reviewed_at = "rejected", operator, utcnow()
        r.note = body.note.strip()
        acct = await bank_vault.get(db, "request", r.id)
        if acct is not None:
            await db.delete(acct)
        notified = await tell_request_rejected(
            db,
            request.app.state.settings,
            request_id=r.id,
            kind=r.kind,
            note=r.note,
            to=to,
            resident_id=r.resident_id,
            now=utcnow(),
        )
        await db.commit()
        return {"request": await operator_view(db, r), "notified": notified}


# ------------------------------------------------------------------------- bank accounts

OwnerKind = Annotated[Literal["merchant", "host", "request"], Path()]


def _key_or_503(request: Request) -> str:
    key = request.app.state.settings.bank_key
    if not key:
        raise HTTPException(
            503, {"code": "no_bank_key", "detail": "the bank key is not configured"}
        )
    return key


@router.get("/operator/bank-accounts/{owner_kind}/{owner_id}")
async def bank_account(
    owner_kind: OwnerKind, owner_id: uuid.UUID, _: Operator, request: Request
) -> dict[str, Any] | None:
    """Which account it is: bank, kind, holder and the last four digits. Never the number."""
    async with request.app.state.maker() as db:
        return bank_vault.view(await bank_vault.get(db, owner_kind, owner_id))


@router.post("/operator/bank-accounts/{owner_kind}/{owner_id}/reveal")
async def reveal_bank_account(
    owner_kind: OwnerKind, owner_id: uuid.UUID, operator: Operator, request: Request
) -> dict[str, Any]:
    """The whole number and the holder's ID, to make a transfer. Recorded with who and when."""
    key = _key_or_503(request)
    async with request.app.state.maker() as db:
        acct = await bank_vault.get(db, owner_kind, owner_id)
        if acct is None:
            raise HTTPException(404, {"code": "no_bank_account", "detail": "no bank account"})
        try:
            out = await bank_vault.reveal(db, key, acct, who=operator, now=utcnow())
        except VaultError as e:
            raise HTTPException(503, {"code": "bank_unreadable", "detail": str(e)}) from None
        await db.commit()
        return out


@router.put("/operator/bank-accounts/{owner_kind}/{owner_id}")
async def set_bank_account(
    owner_kind: OwnerKind, owner_id: uuid.UUID, body: BankIn, operator: Operator, request: Request
) -> dict[str, Any] | None:
    key = _key_or_503(request)
    async with request.app.state.maker() as db:
        owner = {"merchant": Merchant, "host": Host, "request": RoleRequest}[owner_kind]
        if await db.get(owner, owner_id) is None:
            raise HTTPException(404, {"code": "not_found", "detail": f"unknown {owner_kind}"})
        acct = await bank_vault.store(
            db, key, owner_kind, owner_id, body, who=operator, now=utcnow()
        )
        await db.commit()
        return bank_vault.view(acct)


@router.get("/merchant/bank")
async def my_bank_account(resident: Resident, request: Request) -> dict[str, Any] | None:
    """A merchant sees which account Zyrcle pays them at: the last four digits, never the number."""
    async with request.app.state.maker() as db:
        m = await db.get(Merchant, resident)
        if m is None or not m.active:
            raise HTTPException(403, {"code": "forbidden", "detail": "only merchants can do this"})
        return bank_vault.view(await bank_vault.get(db, "merchant", resident))


@router.put("/merchant/bank")
async def set_my_bank_account(
    body: BankIn, resident: Resident, request: Request
) -> dict[str, Any] | None:
    """A merchant changes the account Zyrcle pays them at."""
    key = _key_or_503(request)
    async with request.app.state.maker() as db:
        m = await db.get(Merchant, resident)
        if m is None or not m.active:
            raise HTTPException(403, {"code": "forbidden", "detail": "only merchants can do this"})
        acct = await bank_vault.store(
            db, key, "merchant", resident, body, who=f"merchant:{resident}", now=utcnow()
        )
        await db.commit()
        return bank_vault.view(acct)
