"""Paying merchants and redeeming ZYR (docs/adr/0029): participants, merchants and operators."""

import uuid
from datetime import date
from typing import Annotated, Any, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import or_, select

from . import auth, merchant_export
from .chain import load_account_file
from .deps import Operator, Resident
from .errors import SessionError
from .models import Host, Merchant, RedemptionRequest, Site
from .models import Resident as ResidentRow
from .payments import PaymentService, redemption_view
from .welcome import welcome_merchant

router = APIRouter(prefix="/v1", tags=["payments"])


def payments_dep(request: Request) -> PaymentService:
    return request.app.state.payments


Payments = Annotated[PaymentService, Depends(payments_dep)]


def _http(e: SessionError) -> HTTPException:
    return HTTPException(e.status, {"code": e.code, "detail": e.detail})


class ChargeIn(BaseModel):
    amount_cop: int = Field(gt=0, le=1_000_000)
    concept: str = Field(default="", max_length=120)


class SignedIn(BaseModel):
    signature: str = Field(pattern=r"^0x[0-9a-fA-F]{130}$")
    deadline: int = Field(gt=0)
    nonce: int = Field(ge=0)


class RedeemIn(BaseModel):
    amount_cop: int = Field(gt=0, le=100_000_000)


class PartIn(BaseModel):
    """Pay only this much of a charge in ZYR; the rest goes to the merchant outside Zyrcle
    (docs/adr/0052). Absent: the whole charge."""

    amount_cop: int | None = Field(default=None, gt=0, le=1_000_000)


class PaySignedIn(SignedIn):
    amount_cop: int | None = Field(default=None, gt=0, le=1_000_000)


# ---------------------------------------------------------------- participants


@router.get("/payments/{payment_id}")
async def get_payment(payment_id: uuid.UUID, _: Resident, payments: Payments) -> dict[str, Any]:
    try:
        return await payments.get(payment_id)
    except SessionError as e:
        raise _http(e) from None


@router.post("/payments/{payment_id}/intent")
async def payment_intent(
    payment_id: uuid.UUID, resident: Resident, payments: Payments, body: PartIn | None = None
) -> dict[str, Any]:
    """The EIP-712 message the payer's phone signs: one transfer from their account."""
    try:
        return await payments.payment_intent(
            payment_id, resident, body.amount_cop if body else None
        )
    except SessionError as e:
        raise _http(e) from None


@router.post("/payments/{payment_id}/pay")
async def pay(
    payment_id: uuid.UUID, body: PaySignedIn, resident: Resident, payments: Payments
) -> dict[str, Any]:
    try:
        return await payments.pay(
            payment_id, resident, body.signature, body.deadline, body.nonce, body.amount_cop
        )
    except SessionError as e:
        raise _http(e) from None


# ---------------------------------------------------------------- merchants


@router.get("/merchant")
async def merchant_home(resident: Resident, payments: Payments) -> dict[str, Any]:
    try:
        return await payments.merchant_home(resident)
    except SessionError as e:
        raise _http(e) from None


@router.post("/merchant/charges", status_code=201)
async def charge(body: ChargeIn, resident: Resident, payments: Payments) -> dict[str, Any]:
    try:
        return await payments.charge(resident, body.amount_cop, body.concept)
    except SessionError as e:
        raise _http(e) from None


@router.post("/merchant/redemptions", status_code=201)
async def redemption_intent(
    body: RedeemIn, resident: Resident, payments: Payments
) -> dict[str, Any]:
    try:
        return await payments.redemption_intent(resident, body.amount_cop)
    except SessionError as e:
        raise _http(e) from None


@router.post("/merchant/redemptions/{redemption_id}/sign")
async def sign_redemption(
    redemption_id: uuid.UUID, body: SignedIn, resident: Resident, payments: Payments
) -> dict[str, Any]:
    try:
        return await payments.sign_redemption(
            redemption_id, resident, body.signature, body.deadline, body.nonce
        )
    except SessionError as e:
        raise _http(e) from None


ExportFormat = Annotated[merchant_export.Format, Query(alias="format")]


async def _export(
    request: Request, merchant_id: uuid.UUID, start: date, end: date, fmt: str, operator: bool
) -> Response:
    """The accounting export (docs/adr/0045). A merchant the operator switched off still gets
    theirs: the movements happened, and the bookkeeping needs them."""
    async with request.app.state.maker() as db:
        merchant = await db.get(Merchant, merchant_id)
        if merchant is None:
            if operator:
                raise HTTPException(404, {"code": "not_found", "detail": "unknown merchant"})
            raise HTTPException(403, {"code": "forbidden", "detail": "only merchants can do this"})
        try:
            out = await merchant_export.export(
                db,
                merchant,
                start,
                end,
                fmt,
                ZoneInfo(request.app.state.settings.timezone),
                auth.utcnow(),
            )
        except ValueError as e:
            raise HTTPException(422, {"code": "invalid", "detail": str(e)}) from None
    return Response(
        out.content,
        media_type=out.media_type,
        headers={"Content-Disposition": f'attachment; filename="{out.filename}"'},
    )


@router.get("/merchant/export")
async def export_mine(
    resident: Resident, request: Request, start: date, end: date, fmt: ExportFormat = "csv"
) -> Response:
    """The merchant's own charges and redemptions from `start` to `end` (local dates, both
    included), as CSV or Excel."""
    return await _export(request, resident, start, end, fmt, operator=False)


# ---------------------------------------------------------------- operator


class MerchantIn(BaseModel):
    address: str = Field(pattern=r"^0x[0-9a-fA-F]{40}$")
    name: str = Field(min_length=1, max_length=200)
    nit: str = Field(min_length=3, max_length=32, description="tax id, the KYC reference")
    host_id: uuid.UUID | None = None
    active: bool = True
    # Where participants find it (docs/adr/0041); shown publicly.
    site_id: uuid.UUID | None = None
    place: str | None = Field(default=None, max_length=200)
    hours: str | None = Field(default=None, max_length=120)
    offer: str | None = Field(default=None, max_length=300)


class SettleIn(BaseModel):
    bank_ref: str = Field(min_length=1, max_length=100)


def _text(value: str | None) -> str | None:
    return (value or "").strip() or None


def merchant_view(m: Merchant, r: ResidentRow) -> dict[str, Any]:
    return {
        "resident_id": str(m.resident_id),
        "address": r.address,
        "name": m.name,
        "nit": m.nit,
        "host_id": str(m.host_id) if m.host_id else None,
        "active": m.active,
        "site_id": str(m.site_id) if m.site_id else None,
        "place": m.place,
        "hours": m.hours,
        "offer": m.offer,
    }


@router.post("/operator/merchants", status_code=201)
async def name_merchant(body: MerchantIn, _: Operator, request: Request) -> dict[str, Any]:
    address = body.address.lower()
    async with request.app.state.maker() as db:
        resident = await db.scalar(
            select(ResidentRow).where(
                or_(ResidentRow.address == address, ResidentRow.owner_address == address)
            )
        )
        if resident is None:
            raise HTTPException(
                404, {"code": "not_found", "detail": "no participant has signed in with that"}
            )
        m, notified = await grant_merchant(db, request.app.state.settings, resident, body)
        await db.commit()
        return {**merchant_view(m, resident), "notified": notified}


class MerchantFields(BaseModel):
    """What a merchant is, without whose account it is."""

    name: str = Field(min_length=1, max_length=200)
    nit: str = Field(min_length=3, max_length=32, description="tax id, the KYC reference")
    host_id: uuid.UUID | None = None
    active: bool = True
    site_id: uuid.UUID | None = None
    place: str | None = Field(default=None, max_length=200)
    hours: str | None = Field(default=None, max_length=120)
    offer: str | None = Field(default=None, max_length=300)


async def grant_merchant(
    db, settings, resident: ResidentRow, body: MerchantFields | MerchantIn
) -> tuple[Merchant, list[str]]:
    """Name (or update, or switch) a merchant, in the caller's transaction. Also what approving a
    merchant's request does (docs/adr/0052)."""
    if body.host_id is not None and await db.get(Host, body.host_id) is None:
        raise HTTPException(404, {"code": "not_found", "detail": "unknown host"})
    if body.site_id is not None:
        site = await db.get(Site, body.site_id)
        if site is None or site.host_id != body.host_id:
            raise HTTPException(
                422,
                {"code": "invalid", "detail": "the site must belong to the merchant's host"},
            )
    m = await db.get(Merchant, resident.id)
    was_active = m is not None and m.active
    if m is None:
        m = Merchant(resident_id=resident.id, name=body.name, nit=body.nit)
        db.add(m)
    m.name, m.nit, m.host_id, m.active = body.name, body.nit, body.host_id, body.active
    m.site_id, m.place = body.site_id, _text(body.place)
    m.hours, m.offer = _text(body.hours), _text(body.offer)
    # Told once the role starts, by email and in the app (docs/adr/0051).
    notified: list[str] = []
    if m.active and not was_active:
        notified = await welcome_merchant(db, settings, resident, name=m.name, now=auth.utcnow())
    return m, notified


@router.get("/operator/merchants")
async def list_merchants(_: Operator, request: Request) -> list[dict[str, Any]]:
    async with request.app.state.maker() as db:
        rows = await db.execute(
            select(Merchant, ResidentRow)
            .join(ResidentRow, ResidentRow.id == Merchant.resident_id)
            .order_by(Merchant.name)
        )
        return [merchant_view(m, r) for m, r in rows]


@router.get("/operator/merchants/{resident_id}/export")
async def export_for_operator(
    resident_id: uuid.UUID,
    _: Operator,
    request: Request,
    start: date,
    end: date,
    fmt: ExportFormat = "csv",
) -> Response:
    """The same export as the merchant's, from the console."""
    return await _export(request, resident_id, start, end, fmt, operator=True)


@router.get("/merchants")
async def where_to_spend(request: Request) -> list[dict[str, Any]]:
    """Public: the active merchants of each host, where to find them and what they sell
    (docs/adr/0041). Never the tax id or the account."""
    async with request.app.state.maker() as db:
        rows = await db.execute(
            select(Merchant, Host, Site)
            .join(Host, Host.id == Merchant.host_id)
            .outerjoin(Site, Site.id == Merchant.site_id)
            .where(Merchant.active.is_(True))
            .order_by(Host.name, Site.name.nulls_last(), Merchant.name)
        )
        return [
            {
                "name": m.name,
                "host": {"id": str(h.id), "name": h.name},
                "site": {"id": str(s.id), "name": s.name} if s is not None else None,
                "place": m.place,
                "hours": m.hours,
                "offer": m.offer,
            }
            for m, h, s in rows
        ]


@router.get("/operator/redemptions")
async def list_redemptions(
    _: Operator,
    request: Request,
    status: Literal["requested", "pending", "settled", "refunded", "failed"] | None = None,
) -> list[dict[str, Any]]:
    async with request.app.state.maker() as db:
        query = (
            select(RedemptionRequest, Merchant)
            .join(Merchant, Merchant.resident_id == RedemptionRequest.merchant_id)
            .where(RedemptionRequest.status != "signing")
            .order_by(RedemptionRequest.created_at.desc())
            .limit(100)
        )
        if status is not None:
            query = query.where(RedemptionRequest.status == status)
        return [
            {
                **redemption_view(r),
                "merchant": m.name,
                "nit": m.nit,
                "merchant_id": str(m.resident_id),
            }
            for r, m in await db.execute(query)
        ]


def _operator_key(request: Request):
    settings = request.app.state.settings
    if not settings.sales_enabled:
        raise HTTPException(503, {"code": "unavailable", "detail": "no Treasury operator key"})
    return load_account_file(settings.operator_key_file)


@router.post("/operator/redemptions/{redemption_id}/settle")
async def settle(
    redemption_id: uuid.UUID,
    body: SettleIn,
    operator: Operator,
    request: Request,
    payments: Payments,
) -> dict[str, Any]:
    """The pesos were transferred to the merchant: retire the ZYR and lower the backing."""
    try:
        return await payments.decide_redemption(
            redemption_id, True, body.bank_ref, operator, _operator_key(request)
        )
    except SessionError as e:
        raise _http(e) from None


@router.post("/operator/redemptions/{redemption_id}/refund")
async def refund(
    redemption_id: uuid.UUID, operator: Operator, request: Request, payments: Payments
) -> dict[str, Any]:
    try:
        return await payments.decide_redemption(
            redemption_id, False, None, operator, _operator_key(request)
        )
    except SessionError as e:
        raise _http(e) from None
