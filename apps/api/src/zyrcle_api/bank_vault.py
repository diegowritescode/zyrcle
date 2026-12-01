"""Bank accounts kept encrypted (docs/adr/0052).

Zyrcle transfers pesos to merchants (their redemptions) and to institutions (their share of each
sale). The account number and the holder's ID number are sealed with AES-256-GCM under the server's
bank key, `ZYRCLE_BANK_KEY`, which lives in the environment and never in the database. A database
dump, and its copies off the server, carry them only sealed.

Each sealed value is bound to its owner (`merchant:<resident id>`, `host:<host id>`,
`request:<request id>`) as associated data: moved to another row, it no longer opens. Moving an
account from a request to the merchant or host it became opens it and seals it again.

The format is `v1:<base64 of the 12-byte nonce and the ciphertext>`, so a second key can come later
without guessing which one sealed what.
"""

import base64
import json
import os
import re
import uuid
from datetime import datetime
from typing import Any

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import BankAccount, BankReveal

VERSION = "v1"


class VaultError(Exception):
    pass


def _key(encoded: str) -> bytes:
    try:
        key = base64.b64decode(encoded, validate=True)
    except ValueError:
        raise VaultError("the bank key is not base64") from None
    if len(key) != 32:
        raise VaultError("the bank key must be 32 bytes")
    return key


def new_key() -> str:
    """A fresh bank key, for `deploy/.env`."""
    return base64.b64encode(os.urandom(32)).decode()


def seal(encoded_key: str, owner: str, secret: dict[str, str]) -> str:
    nonce = os.urandom(12)
    data = json.dumps(secret, separators=(",", ":"), sort_keys=True).encode()
    ct = AESGCM(_key(encoded_key)).encrypt(nonce, data, owner.encode())
    return f"{VERSION}:" + base64.b64encode(nonce + ct).decode()


def unseal(encoded_key: str, owner: str, sealed: str) -> dict[str, str]:
    version, _, body = sealed.partition(":")
    if version != VERSION:
        raise VaultError(f"unknown sealed format {version!r}")
    raw = base64.b64decode(body)
    try:
        data = AESGCM(_key(encoded_key)).decrypt(raw[:12], raw[12:], owner.encode())
    except InvalidTag:
        raise VaultError("this bank account does not open with this key and owner") from None
    return json.loads(data)


class BankIn(BaseModel):
    """A bank account as a person types it."""

    bank: str = Field(min_length=2, max_length=80)
    account_type: str = Field(pattern=r"^(ahorros|corriente)$")
    number: str = Field(min_length=4, max_length=40)
    holder_name: str = Field(min_length=2, max_length=200)
    holder_id_type: str = Field(pattern=r"^(CC|CE|NIT|PP)$")
    holder_id: str = Field(min_length=3, max_length=30)

    @field_validator("number", "holder_id")
    @classmethod
    def _digits(cls, v: str) -> str:
        # People write account numbers with spaces and dashes; NITs with a dash before the check
        # digit. Keep digits (and letters, for passports), drop the rest.
        cleaned = re.sub(r"[^0-9A-Za-z]", "", v)
        if len(cleaned) < 3:
            raise ValueError("too short")
        return cleaned.upper()

    @field_validator("bank", "holder_name")
    @classmethod
    def _strip(cls, v: str) -> str:
        return " ".join(v.split())


def owner_ref(kind: str, owner_id: uuid.UUID) -> str:
    return f"{kind}:{owner_id}"


def view(acct: BankAccount | None) -> dict[str, Any] | None:
    """What the console shows without asking: never the number, never the holder's ID."""
    if acct is None:
        return None
    return {
        "bank": acct.bank,
        "account_type": acct.account_type,
        "holder_name": acct.holder_name,
        "holder_id_type": acct.holder_id_type,
        "last4": acct.last4,
        "updated_at": acct.updated_at.isoformat(),
        "updated_by": acct.updated_by,
    }


async def get(db: AsyncSession, kind: str, owner_id: uuid.UUID) -> BankAccount | None:
    return await db.scalar(
        select(BankAccount).where(BankAccount.owner_kind == kind, BankAccount.owner_id == owner_id)
    )


async def store(
    db: AsyncSession,
    encoded_key: str,
    kind: str,
    owner_id: uuid.UUID,
    body: BankIn,
    *,
    who: str | None,
    now: datetime,
) -> BankAccount:
    """Create or replace the owner's account."""
    acct = await get(db, kind, owner_id)
    if acct is None:
        acct = BankAccount(id=uuid.uuid4(), owner_kind=kind, owner_id=owner_id, created_at=now)
        db.add(acct)
    acct.bank, acct.account_type, acct.holder_name = body.bank, body.account_type, body.holder_name
    acct.holder_id_type, acct.last4 = body.holder_id_type, body.number[-4:]
    acct.sealed = seal(
        encoded_key,
        owner_ref(kind, owner_id),
        {"number": body.number, "holder_id": body.holder_id},
    )
    acct.updated_by, acct.updated_at = who, now
    return acct


async def move(
    db: AsyncSession,
    encoded_key: str,
    from_kind: str,
    from_id: uuid.UUID,
    to_kind: str,
    to_id: uuid.UUID,
    *,
    who: str,
    now: datetime,
) -> BankAccount | None:
    """A request's account becomes the merchant's or the host's: opened, and sealed to its new
    owner. Replaces what the new owner had."""
    acct = await get(db, from_kind, from_id)
    if acct is None:
        return None
    secret = unseal(encoded_key, owner_ref(from_kind, from_id), acct.sealed)
    old = await get(db, to_kind, to_id)
    if old is not None:
        await db.delete(old)
        await db.flush()
    acct.owner_kind, acct.owner_id = to_kind, to_id
    acct.sealed = seal(encoded_key, owner_ref(to_kind, to_id), secret)
    acct.updated_by, acct.updated_at = who, now
    return acct


async def reveal(
    db: AsyncSession, encoded_key: str, acct: BankAccount, *, who: str, now: datetime
) -> dict[str, Any]:
    """The whole account, for the operator about to transfer. Recorded with who and when."""
    secret = unseal(encoded_key, owner_ref(acct.owner_kind, acct.owner_id), acct.sealed)
    db.add(BankReveal(id=uuid.uuid4(), bank_account_id=acct.id, revealed_by=who, created_at=now))
    return {**(view(acct) or {}), "number": secret["number"], "holder_id": secret["holder_id"]}
