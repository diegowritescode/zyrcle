"""Asking for a part (docs/adr/0052): requests from the app and the web, approved or rejected in
the console, and the bank accounts they carry, kept encrypted."""

import uuid
from types import SimpleNamespace

import pytest
from sqlalchemy import select

from zyrcle_api import bank_vault
from zyrcle_api.bank_vault import BankIn, VaultError
from zyrcle_api.models import (
    BankAccount,
    BankReveal,
    CenterUser,
    EmailMessage,
    Host,
    Notification,
    RoleRequest,
)
from zyrcle_api.settlement import SettlementWorker

from .helpers import OPS, headers, sign_in, wait_for
from .test_welcome import push_token, with_email

KEY = bank_vault.new_key()
BANK = {
    "bank": "Bancolombia",
    "account_type": "ahorros",
    "number": "123-456789-01",
    "holder_name": "Tienda  La Esquina",
    "holder_id_type": "NIT",
    "holder_id": "900.123.456-7",
}


# ----------------------------------------------------------------------- the vault, on its own


def test_a_sealed_account_opens_only_with_its_key_and_its_owner():
    owner = bank_vault.owner_ref("merchant", uuid.uuid4())
    sealed = bank_vault.seal(KEY, owner, {"number": "12345678901", "holder_id": "9001234567"})
    assert "12345678901" not in sealed and sealed.startswith("v1:")
    assert bank_vault.unseal(KEY, owner, sealed)["number"] == "12345678901"
    with pytest.raises(VaultError):
        bank_vault.unseal(KEY, bank_vault.owner_ref("merchant", uuid.uuid4()), sealed)
    with pytest.raises(VaultError):
        bank_vault.unseal(bank_vault.new_key(), owner, sealed)


def test_a_typed_account_keeps_digits_and_drops_the_dashes():
    b = BankIn(**BANK)
    assert (b.number, b.holder_id, b.holder_name) == (
        "12345678901",
        "9001234567",
        "Tienda La Esquina",
    )
    with pytest.raises(VaultError):
        bank_vault.seal("not-base64!", "x", {})


def test_an_institution_paid_by_transfer_is_paid_through_the_custody_key():
    worker = SettlementWorker(None, None, None, None, custody="0xABC")  # type: ignore[arg-type]
    transfer = SimpleNamespace(payout_mode="transfer", payout_address="0xstore")
    account = SimpleNamespace(payout_mode="account", payout_address="0xstore")
    assert worker._host_address(transfer) == "0xabc"  # type: ignore[arg-type]
    assert worker._host_address(account) == "0xstore"  # type: ignore[arg-type]
    # Without the custody key, a transfer-paid share waits, as one without an address did.
    assert SettlementWorker(None, None, None, None)._host_address(transfer) is None  # type: ignore[arg-type]


# ----------------------------------------------------------------------------- through the API


async def an_admin(client) -> str:
    email = f"admin-{uuid.uuid4().hex[:8]}@zyrcle.test"
    r = await client.post(
        "/v1/operator/operators", headers=OPS, json={"email": email, "name": "Ana", "role": "admin"}
    )
    assert r.status_code == 201, r.text
    return email


async def a_host(client, name: str) -> dict:
    r = await client.post(
        "/v1/operator/hosts", headers=OPS, json={"name": name, "kind": "university"}
    )
    assert r.status_code == 201, r.text
    return r.json()


async def pending(client, request_id: str) -> dict:
    rows = (await client.get("/v1/operator/requests", headers=OPS)).json()
    return next(r for r in rows if r["id"] == request_id)


@pytest.mark.integration
async def test_a_participant_asks_to_collect_and_the_admin_approves(app, client, settings, resend):
    admin = await an_admin(client)
    host = await a_host(client, f"Campus Norte {uuid.uuid4().hex[:4]}")
    me = await sign_in(client, settings)
    await with_email(client, resend, settings, me, f"camila-{uuid.uuid4().hex[:6]}@zyrcle.test")

    options = (await client.get("/v1/requests/options")).json()
    assert options["bank"] is False and any(h["id"] == host["id"] for h in options["hosts"])

    body = {
        "kind": "collector",
        "name": "Camila Ruiz",
        "phone": "+57 300 123 4567",
        "host_id": host["id"],
    }
    r = await client.post("/v1/me/requests", headers=headers(me), json=body)
    assert r.status_code == 201, r.text
    req = r.json()
    assert (req["kind"], req["status"]) == ("collector", "pending")
    r = await client.post("/v1/me/requests", headers=headers(me), json=body)
    assert r.status_code == 409  # one pending request per kind

    # Every admin hears requests are waiting, once an hour however many arrive.
    await wait_for(lambda: resend.to(admin, kind="request_new"), timeout=5)
    other = await sign_in(client, settings)
    r = await client.post("/v1/me/requests", headers=headers(other), json={**body, "name": "Otro"})
    assert r.status_code == 201
    async with app.state.maker() as db:
        to_admin = await db.scalars(
            select(EmailMessage).where(EmailMessage.to == admin, EmailMessage.kind == "request_new")
        )
        assert len(list(to_admin)) == 1

    row = await pending(client, req["id"])
    assert row["account"]["address"] == me["address"] and row["phone"] == "+573001234567"
    assert row["host_name"] == host["name"] and row["bank"] is None
    count = (await client.get("/v1/operator/requests/pending-count", headers=OPS)).json()
    assert count["pending"] >= 2

    r = await client.post(f"/v1/operator/requests/{req['id']}/approve", headers=OPS, json={})
    assert r.status_code == 200, r.text
    assert r.json()["request"]["status"] == "approved" and r.json()["notified"] == ["email"]
    collector = await client.get("/v1/collector", headers=headers(me))
    assert collector.status_code == 200
    mine = (await client.get("/v1/me/requests", headers=headers(me))).json()
    assert mine[0]["status"] == "approved"
    r = await client.post(f"/v1/operator/requests/{req['id']}/approve", headers=OPS, json={})
    assert r.status_code == 409  # approved once
    r = await client.post("/v1/me/requests", headers=headers(me), json=body)
    assert r.status_code == 409  # already collects


@pytest.mark.integration
async def test_a_store_asks_with_its_bank_account_kept_encrypted(
    app, client, settings, resend, monkeypatch
):
    host = await a_host(client, f"Campus Sur {uuid.uuid4().hex[:4]}")
    shop = await sign_in(client, settings)
    body = {
        "kind": "merchant",
        "name": "Luis Pérez",
        "phone": "3001112233",
        "store_name": "Tienda La Esquina",
        "nit": "900123456-7",
        "host_id": host["id"],
        "place": "Bloque 3, primer piso",
        "bank": BANK,
    }
    # Without the bank key, nobody is asked for an account, and one sent is refused.
    r = await client.post("/v1/me/requests", headers=headers(shop), json=body)
    assert r.status_code == 422 and "bank" in r.text

    monkeypatch.setattr(settings, "bank_key", KEY)
    assert (await client.get("/v1/requests/options")).json()["bank"] is True
    r = await client.post(
        "/v1/me/requests",
        headers=headers(shop),
        json={k: v for k, v in body.items() if k != "bank"},
    )
    assert r.status_code == 422 and "bank account is needed" in r.text
    r = await client.post("/v1/me/requests", headers=headers(shop), json=body)
    assert r.status_code == 201, r.text
    req = r.json()

    row = await pending(client, req["id"])
    assert row["bank"]["last4"] == "8901" and row["details"]["store_name"] == "Tienda La Esquina"
    assert "number" not in row["bank"]
    async with app.state.maker() as db:
        sealed = (await db.scalars(select(BankAccount.sealed))).all()
        assert all("12345678901" not in s and "9001234567" not in s for s in sealed)

    r = await client.post(
        f"/v1/operator/requests/{req['id']}/approve",
        headers=OPS,
        json={"hours": "7 a. m. a 6 p. m."},
    )
    assert r.status_code == 200, r.text
    me = (await client.get("/v1/me", headers=headers(shop))).json()
    assert me["merchant"] == "Tienda La Esquina"
    merchant_id = shop["id"]

    # The account moved to the merchant, sealed to its new owner.
    view = (
        await client.get(f"/v1/operator/bank-accounts/merchant/{merchant_id}", headers=OPS)
    ).json()
    assert view["last4"] == "8901" and view["holder_name"] == "Tienda La Esquina"
    assert (
        await client.get(f"/v1/operator/bank-accounts/request/{req['id']}", headers=OPS)
    ).json() is None
    r = await client.post(f"/v1/operator/bank-accounts/merchant/{merchant_id}/reveal", headers=OPS)
    assert r.status_code == 200 and r.json()["number"] == "12345678901"
    async with app.state.maker() as db:
        reveals = list(await db.scalars(select(BankReveal.revealed_by)))
        assert "token" in reveals  # who saw it, recorded

    mine = (await client.get("/v1/merchant/bank", headers=headers(shop))).json()
    assert mine["last4"] == "8901" and "number" not in mine
    r = await client.put(
        "/v1/merchant/bank", headers=headers(shop), json={**BANK, "number": "555000111"}
    )
    assert r.status_code == 200 and r.json()["last4"] == "0111"


@pytest.mark.integration
async def test_an_institution_asks_from_the_web_and_becomes_a_host(
    app, client, settings, resend, monkeypatch
):
    monkeypatch.setattr(settings, "bank_key", KEY)
    email = f"rectoria-{uuid.uuid4().hex[:6]}@universidad.test"
    body = {
        "kind": "host",
        "name": "Marta Gómez",
        "email": email.upper(),
        "phone": "6044445566",
        "org_name": "Universidad del Valle de Aburrá",
        "host_kind": "university",
        "campuses": "Sede principal, Calle 10; sede Robledo",
        "payout_mode": "transfer",
        "bank": {**BANK, "holder_name": "Universidad del Valle de Aburrá"},
    }
    r = await client.post("/v1/requests", json={**body, "email": "no es un correo"})
    assert r.status_code == 422
    r = await client.post("/v1/requests", json={k: v for k, v in body.items() if k != "bank"})
    assert r.status_code == 422  # paid by transfer: the account is needed
    r = await client.post("/v1/requests", json=body)
    assert r.status_code == 201, r.text
    req = r.json()
    assert (await client.post("/v1/requests", json=body)).status_code == 409
    await wait_for(lambda: resend.to(email, kind="request_received"), timeout=5)

    r = await client.post(f"/v1/operator/requests/{req['id']}/approve", headers=OPS, json={})
    assert r.status_code == 200, r.text
    assert r.json()["notified"] == ["email"]
    host_id = uuid.UUID(r.json()["request"]["result_ref"])
    async with app.state.maker() as db:
        host = await db.get(Host, host_id)
        assert host is not None
        assert (host.payout_mode, host.monthly_report, host.report_emails) == (
            "transfer",
            True,
            [email],
        )
    view = (await client.get(f"/v1/operator/bank-accounts/host/{host_id}", headers=OPS)).json()
    assert view["last4"] == "8901"
    await wait_for(lambda: resend.to(email, kind="welcome_report"), timeout=5)
    # Without the custody key, what it is owed cannot be told, and nothing can be paid out.
    payouts = (await client.get(f"/v1/operator/hosts/{host_id}/payouts", headers=OPS)).json()
    assert (payouts["custody"], payouts["owed_cop"]) == (False, None)
    r = await client.post(f"/v1/operator/hosts/{host_id}/payouts", headers=OPS)
    assert r.status_code == 503 and r.json()["detail"]["code"] == "no_custody"


@pytest.mark.integration
async def test_a_collection_center_asks_and_gets_its_portal(app, client, resend):
    email = f"bascula-{uuid.uuid4().hex[:6]}@acopio.test"
    r = await client.post(
        "/v1/requests",
        json={
            "kind": "center",
            "name": "Jorge Ríos",
            "email": email,
            "phone": "3105556677",
            "org_name": f"Reciclajes La 30 {uuid.uuid4().hex[:4]}",
            "tax_id": "901222333-1",
            "address": "Carrera 30 # 10-20",
        },
    )
    assert r.status_code == 201, r.text
    r = await client.post(f"/v1/operator/requests/{r.json()['id']}/approve", headers=OPS, json={})
    assert r.status_code == 200, r.text
    assert r.json()["notified"] == ["email"]
    async with app.state.maker() as db:
        user = await db.scalar(select(CenterUser).where(CenterUser.email == email))
        assert user is not None and user.active
    await wait_for(lambda: resend.to(email, kind="welcome_center"), timeout=5)


@pytest.mark.integration
async def test_a_rejected_request_says_why_and_forgets_the_bank_account(
    app, client, settings, resend, expo, monkeypatch
):
    monkeypatch.setattr(settings, "bank_key", KEY)
    host = await a_host(client, f"Campus Este {uuid.uuid4().hex[:4]}")
    shop = await sign_in(client, settings)
    email = f"luisa-{uuid.uuid4().hex[:6]}@zyrcle.test"
    await with_email(client, resend, settings, shop, email)
    r = await client.put(
        "/v1/me/push-token",
        headers=headers(shop),
        json={"token": push_token(), "platform": "android"},
    )
    assert r.status_code in (200, 204), r.text
    r = await client.post(
        "/v1/me/requests",
        headers=headers(shop),
        json={
            "kind": "merchant",
            "name": "Luisa",
            "phone": "3009998877",
            "store_name": "Papelería Luisa",
            "nit": "123456789",
            "host_id": host["id"],
            "bank": BANK,
        },
    )
    assert r.status_code == 201, r.text
    req_id = r.json()["id"]
    r = await client.post(f"/v1/operator/requests/{req_id}/reject", headers=OPS, json={"note": ""})
    assert r.status_code == 422  # the person is told why
    note = "Ese NIT no corresponde a un comercio del campus."
    r = await client.post(
        f"/v1/operator/requests/{req_id}/reject", headers=OPS, json={"note": note}
    )
    assert r.status_code == 200, r.text
    assert r.json()["notified"] == ["email", "push"]
    mine = (await client.get("/v1/me/requests", headers=headers(shop))).json()
    assert (mine[0]["status"], mine[0]["note"]) == ("rejected", note)
    await wait_for(lambda: resend.to(email, kind="request_rejected"), timeout=5)
    async with app.state.maker() as db:
        assert await bank_vault.get(db, "request", uuid.UUID(req_id)) is None
        push = await db.scalar(
            select(Notification).where(
                Notification.kind == "request_rejected",
                Notification.resident_id == uuid.UUID(shop["id"]),
            )
        )
        assert push is not None and push.data["url"] == "/account"
        req = await db.get(RoleRequest, uuid.UUID(req_id))
        assert req is not None and req.reviewed_by == "token"
    # A new request is allowed once the last one was answered.
    r = await client.post(
        "/v1/me/requests",
        headers=headers(shop),
        json={"kind": "collector", "name": "Luisa", "phone": "3009998877"},
    )
    assert r.status_code == 201
