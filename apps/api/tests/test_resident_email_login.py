"""Participants sign in from a browser with an emailed code (docs/adr/0050): one code signs up a new
address with the browser's key, or opens an email session on the account that already uses it.
An email session can look and deposit, never move money or change the account."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from eth_account import Account
from eth_account.messages import encode_defunct
from sqlalchemy import update

from zyrcle_api.auth import build_siwe
from zyrcle_api.models import OperatorCode, Resident

from .helpers import wait_for

pytestmark = pytest.mark.integration


async def code_for(client, resend, email: str, app=None) -> str:
    if app is not None:
        # The one-minute wait between codes is not what this test is about.
        async with app.state.maker() as db:
            await db.execute(
                update(OperatorCode)
                .where(OperatorCode.email == email)
                .values(created_at=OperatorCode.created_at - timedelta(minutes=2))
            )
            await db.commit()
    before = len(resend.to(email, kind="code_"))
    r = await client.post("/v1/auth/email/code", json={"email": email})
    assert r.status_code == 202, r.text
    await wait_for(lambda: len(resend.to(email, kind="code_")) > before, timeout=5)
    return resend.last_code(email)


async def browser_proof(client, settings, key) -> dict:
    nonce = (await client.post("/v1/auth/nonce")).json()["nonce"]
    message = build_siwe(
        settings.siwe_domain, key.address, settings.chain_id, nonce, datetime.now(UTC)
    )
    return {
        "message": message,
        "signature": key.sign_message(encode_defunct(text=message)).signature.hex(),
    }


def bearer(answer: dict) -> dict:
    return {"Authorization": f"Bearer {answer['token']}"}


async def test_one_code_signs_up_then_signs_in_from_another_browser(client, resend, settings, app):
    email = f"estudiante-{uuid.uuid4().hex[:6]}@campus.test"

    # A new address with no proof of a key is refused before the code is spent.
    code = await code_for(client, resend, email)
    r = await client.post("/v1/auth/email", json={"email": email, "code": code})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "signature_required", r.text

    # With the browser's key the same code creates the account and verifies the address.
    key = Account.create()
    r = await client.post(
        "/v1/auth/email",
        json={"email": email, "code": code, **await browser_proof(client, settings, key)},
    )
    assert r.status_code == 200, r.text
    signup = r.json()
    assert signup["via"] == "key" and signup["created"] is True and signup["email"] == email
    assert signup["owner"] == key.address.lower()
    me = await client.get("/v1/me", headers=bearer(signup))
    assert me.status_code == 200 and me.json()["resident_id"] == signup["resident_id"], me.text

    # A code is spent once.
    r = await client.post("/v1/auth/email", json={"email": email, "code": code})
    assert r.status_code == 401, r.text

    # Another browser, without the key: the code opens an email session on the same account.
    r = await client.post("/v1/auth/email", json={"email": email, "code": "000000"})
    assert r.status_code == 401, r.text
    code = await code_for(client, resend, email, app)
    r = await client.post("/v1/auth/email", json={"email": email, "code": code})
    assert r.status_code == 200, r.text
    session = r.json()
    assert session["via"] == "email" and session["created"] is False
    assert (
        session["resident_id"] == signup["resident_id"] and session["address"] == signup["address"]
    )
    h = bearer(session)

    # It can look and book a turn...
    for path in ("/v1/me", "/v1/me/impact", "/v1/me/account", "/v1/bookings"):
        r = await client.get(path, headers=h)
        assert r.status_code == 200, (path, r.text)

    # ...but anything that needs the account's key is refused, without touching the account.
    refused = [
        ("post", "/v1/me/email", {"email": "otro@campus.test"}),
        ("post", "/v1/recovery/code", {"email": email}),
        ("put", "/v1/me/push-token", {"token": "ExponentPushToken[x]", "platform": "android"}),
        ("get", "/v1/merchant", None),
        ("get", "/v1/collector", None),
    ]
    for method, path, body in refused:
        kwargs = {"headers": h} | ({"json": body} if body is not None else {})
        r = await getattr(client, method)(path, **kwargs)
        assert r.status_code == 403 and r.json()["detail"]["code"] == "needs_phone", (path, r.text)

    # Changing the account's email ends every email session opened with the old one.
    async with app.state.maker() as db:
        await db.execute(
            update(Resident)
            .where(Resident.id == uuid.UUID(signup["resident_id"]))
            .values(email=f"nuevo-{uuid.uuid4().hex[:6]}@campus.test")
        )
        await db.commit()
    r = await client.get("/v1/me", headers=h)
    assert r.status_code == 401, r.text
    # The key session on the browser that signed up is untouched.
    assert (await client.get("/v1/me", headers=bearer(signup))).status_code == 200


async def test_a_bad_email_or_a_forged_token_is_refused(client, settings):
    r = await client.post("/v1/auth/email/code", json={"email": "no es un correo"})
    assert r.status_code == 422, r.text
    import jwt

    forged = jwt.encode(
        {"sub": str(uuid.uuid4()), "role": "resident", "via": "email", "exp": 4102444800},
        settings.jwt_secret,
        algorithm="HS256",
    )
    r = await client.get("/v1/me", headers={"Authorization": f"Bearer {forged}"})
    assert r.status_code == 401, r.text
