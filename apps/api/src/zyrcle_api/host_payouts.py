"""Institutions paid in pesos (docs/adr/0052).

An institution paid by transfer has its share of each sale paid on chain to the custody key, which
holds it for them. From the console, the operator pays out what is owed: the custody key hands
those ZYR to the Treasury's `redeem`, exactly as a merchant redeems (docs/adr/0029); the operator
transfers the pesos to the institution's bank account and enters the reference; `settleRedemption`
retires the ZYR and lowers the backing. If the transfer cannot be made, `refundRedemption` gives
the ZYR back to the custody key, and they are owed again.

What is owed comes from the database, not from the custody key's balance, which also holds the gas
it spends: the host parts paid to the custody address (`settlement`), minus the payouts made or in
flight (`host_payout`).
"""

import uuid
from typing import Any

from eth_utils import keccak
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from . import bank_vault
from .auth import utcnow
from .chain import WEI_PER_COP, TxFailed, host_payout_ref, load_account_file
from .deps import Operator
from .models import Host, HostPayout, Settlement
from .welcome import tell_host_paid

router = APIRouter(prefix="/v1/operator", tags=["host payouts"])


def payout_view(p: HostPayout) -> dict[str, Any]:
    return {
        "id": str(p.id),
        "host_id": str(p.host_id),
        "amount_cop": p.amount_cop,
        "status": p.status,
        "request_tx": p.request_tx,
        "decision_tx": p.decision_tx,
        "bank_ref": p.bank_ref,
        "created_by": p.created_by,
        "decided_by": p.decided_by,
        "created_at": p.created_at.isoformat(),
        "updated_at": p.updated_at.isoformat(),
    }


def _custody_address(request: Request) -> str | None:
    settings = request.app.state.settings
    if not settings.custody_key_file:
        return None
    return load_account_file(settings.custody_key_file).address.lower()


async def owed_cop(db, host_id: uuid.UUID, custody: str | None) -> int:
    """The host parts paid to the custody key for this institution, minus its payouts that are
    settled or in flight."""
    if custody is None:
        return 0
    paid = await db.scalar(
        select(func.coalesce(func.sum(Settlement.paid_cop), 0)).where(
            Settlement.party == "host",
            Settlement.party_ref == str(host_id),
            func.lower(Settlement.address) == custody,
            Settlement.paid_cop.is_not(None),
        )
    )
    out = await db.scalar(
        select(func.coalesce(func.sum(HostPayout.amount_cop), 0)).where(
            HostPayout.host_id == host_id, HostPayout.status.in_(("pending", "settled"))
        )
    )
    return int(paid or 0) - int(out or 0)


async def _host(db, host_id: uuid.UUID, lock: bool = False) -> Host:
    host = await db.get(Host, host_id, with_for_update=lock)
    if host is None:
        raise HTTPException(404, {"code": "not_found", "detail": "unknown host"})
    return host


@router.get("/hosts/{host_id}/payouts")
async def host_payouts(host_id: uuid.UUID, _: Operator, request: Request) -> dict[str, Any]:
    """How the institution is paid, what Zyrcle owes it, where to transfer and the last payouts."""
    custody = _custody_address(request)
    async with request.app.state.maker() as db:
        host = await _host(db, host_id)
        payouts = list(
            await db.scalars(
                select(HostPayout)
                .where(HostPayout.host_id == host_id)
                .order_by(HostPayout.created_at.desc())
                .limit(24)
            )
        )
        return {
            "host_id": str(host.id),
            "payout_mode": host.payout_mode,
            "payout_address": host.payout_address,
            "custody": request.app.state.settings.custody_enabled,
            # None without the custody key: what is owed cannot be told, not "nothing".
            "owed_cop": await owed_cop(db, host.id, custody) if custody else None,
            "bank": bank_vault.view(await bank_vault.get(db, "host", host.id)),
            "payouts": [payout_view(p) for p in payouts],
        }


def _chain(request: Request):
    settings = request.app.state.settings
    chain = request.app.state.chain
    if not settings.custody_enabled or chain is None or chain.treasury is None:
        raise HTTPException(
            503,
            {"code": "no_custody", "detail": "paying institutions needs the custody key"},
        )
    return chain


@router.post("/hosts/{host_id}/payouts", status_code=201)
async def start_payout(host_id: uuid.UUID, operator: Operator, request: Request) -> dict[str, Any]:
    """Redeem what is owed to the institution, from the custody key. The pesos are transferred
    next, and the payout settled with the transfer's reference."""
    chain = _chain(request)
    settings = request.app.state.settings
    custody_key = load_account_file(settings.custody_key_file)
    async with request.app.state.maker() as db:
        host = await _host(db, host_id, lock=True)
        if host.payout_mode != "transfer":
            raise HTTPException(
                409, {"code": "paid_at_account", "detail": "this institution is paid at an account"}
            )
        if await bank_vault.get(db, "host", host.id) is None:
            raise HTTPException(
                409,
                {"code": "no_bank_account", "detail": "this institution has no bank account yet"},
            )
        if await db.scalar(
            select(HostPayout.id).where(
                HostPayout.host_id == host.id, HostPayout.status == "pending"
            )
        ):
            raise HTTPException(
                409, {"code": "payout_pending", "detail": "a payout to this institution is pending"}
            )
        owed = await owed_cop(db, host.id, custody_key.address.lower())
        if owed <= 0:
            raise HTTPException(409, {"code": "nothing_owed", "detail": "nothing is owed"})
        if await chain.balance_wei(custody_key.address) < owed * WEI_PER_COP:
            raise HTTPException(
                409,
                {"code": "custody_short", "detail": "the custody key holds less than what is owed"},
            )
        payout = HostPayout(id=uuid.uuid4(), host_id=host.id, amount_cop=owed, status="pending")
        try:
            tx = await chain.redeem(custody_key, host_payout_ref(payout.id), owed * WEI_PER_COP)
        except TxFailed as e:
            raise HTTPException(
                409, {"code": "treasury_refused", "detail": f"the Treasury refused: {e}"}
            ) from None
        now = utcnow()
        payout.request_tx, payout.created_by = tx, operator
        payout.created_at = payout.updated_at = now
        db.add(payout)
        await db.commit()
        return payout_view(payout)


class SettleIn(BaseModel):
    bank_ref: str = Field(min_length=1, max_length=100)


async def _pending(db, payout_id: uuid.UUID) -> HostPayout:
    p = await db.get(HostPayout, payout_id, with_for_update=True)
    if p is None:
        raise HTTPException(404, {"code": "not_found", "detail": "unknown payout"})
    if p.status != "pending":
        raise HTTPException(409, {"code": "payout_closed", "detail": f"this payout is {p.status}"})
    return p


@router.post("/host-payouts/{payout_id}/settle")
async def settle_payout(
    payout_id: uuid.UUID, body: SettleIn, operator: Operator, request: Request
) -> dict[str, Any]:
    """The pesos reached the institution's bank account: retire the ZYR, lower the backing, and
    tell the institution the amount and the reference."""
    chain = _chain(request)
    settings = request.app.state.settings
    operator_key = load_account_file(settings.operator_key_file)
    async with request.app.state.maker() as db:
        p = await _pending(db, payout_id)
        try:
            tx = await chain.settle_redemption(
                operator_key, host_payout_ref(p.id), keccak(text=body.bank_ref)
            )
        except TxFailed as e:
            raise HTTPException(
                409, {"code": "treasury_refused", "detail": f"the Treasury refused: {e}"}
            ) from None
        p.status, p.decision_tx, p.bank_ref = "settled", tx, body.bank_ref
        p.decided_by, p.updated_at = operator, utcnow()
        host = await db.get(Host, p.host_id)
        assert host is not None
        told = await tell_host_paid(
            db,
            settings,
            host,
            payout_id=p.id,
            amount_cop=p.amount_cop,
            bank_ref=body.bank_ref,
            now=utcnow(),
        )
        await db.commit()
        return {**payout_view(p), "notified": told}


@router.post("/host-payouts/{payout_id}/refund")
async def refund_payout(
    payout_id: uuid.UUID, operator: Operator, request: Request
) -> dict[str, Any]:
    """The transfer will not be made: the ZYR go back to the custody key and are owed again."""
    chain = _chain(request)
    operator_key = load_account_file(request.app.state.settings.operator_key_file)
    async with request.app.state.maker() as db:
        p = await _pending(db, payout_id)
        try:
            tx = await chain.refund_redemption(operator_key, host_payout_ref(p.id))
        except TxFailed as e:
            raise HTTPException(
                409, {"code": "treasury_refused", "detail": f"the Treasury refused: {e}"}
            ) from None
        p.status, p.decision_tx = "refunded", tx
        p.decided_by, p.updated_at = operator, utcnow()
        await db.commit()
        return payout_view(p)
