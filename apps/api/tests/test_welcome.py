"""Welcome messages (docs/adr/0051): whoever gets a part in Zyrcle is told it exists, where it is
and how to get in, and the console learns who was told and how."""

import asyncio
import uuid

import pytest
from eth_account import Account
from sqlalchemy import select

from zyrcle_api.models import EmailMessage, Notification

from .helpers import OPS, headers, sign_in, wait_for
from .test_resident_email_login import browser_proof, code_for

pytestmark = pytest.mark.integration


def push_token() -> str:
    return f"ExponentPushToken[welcome-{uuid.uuid4().hex[:12]}]"


async def with_email(client, resend, settings, resident: dict, email: str) -> None:
    """Give a phone account a verified recovery email, as the app does."""
    r = await client.post("/v1/me/email", json={"email": email}, headers=headers(resident))
    assert r.status_code == 202, r.text
    await wait_for(lambda: resend.to(email, kind="code_"), timeout=5)
    r = await client.post(
        "/v1/me/email/verify",
        json={"email": email, "code": resend.last_code(email)},
        headers=headers(resident),
    )
    assert r.status_code == 200, r.text


async def welcomes(resend, email: str, kind: str, count: int = 1) -> list[dict]:
    await wait_for(lambda: len(resend.to(email, kind=kind)) >= count, timeout=5)
    return resend.to(email, kind=kind)


async def test_a_new_operator_is_told_where_the_console_is_and_how_to_get_in(client, resend):
    email = f"nuevo-op-{uuid.uuid4().hex[:6]}@zyrcle.test"
    r = await client.post(
        "/v1/operator/operators",
        headers=OPS,
        json={"email": email, "name": "Marta", "role": "admin"},
    )
    assert r.status_code == 201 and r.json()["notified"] == ["email"], r.text
    [mail] = await welcomes(resend, email, "welcome_operator")
    assert "administrador" in mail["text"]
    assert "https://zyrcle.deviego.xyz/console" in mail["text"]
    assert "/console" in mail["html"] and "código de 6 dígitos" in mail["text"]

    # Switched off and on again the same day: told once.
    op_id = r.json()["id"]
    for active in (False, True):
        r = await client.patch(
            f"/v1/operator/operators/{op_id}", headers=OPS, json={"active": active}
        )
        assert r.status_code == 200, r.text
    assert r.json()["notified"] == ["email"]
    # A rename is not a welcome.
    r = await client.patch(f"/v1/operator/operators/{op_id}", headers=OPS, json={"name": "M."})
    assert r.json()["notified"] == []
    await asyncio.sleep(0.6)  # the worker sends every 0.2 s: a second welcome would be here
    assert len(resend.to(email, kind="welcome_operator")) == 1


async def test_a_collector_hears_by_email_and_in_the_app_and_only_when_the_role_starts(
    app, client, resend, settings
):
    host = (
        await client.post(
            "/v1/operator/hosts", headers=OPS, json={"name": "Campus Robledo", "kind": "public"}
        )
    ).json()
    worker = await sign_in(client, settings)
    email = f"recolector-{uuid.uuid4().hex[:6]}@zyrcle.test"
    await with_email(client, resend, settings, worker, email)
    r = await client.put(
        "/v1/me/push-token",
        json={"token": push_token(), "platform": "android"},
        headers=headers(worker),
    )
    assert r.status_code == 204, r.text

    body = {"address": worker["address"], "name": "Juan", "host_id": host["id"]}
    r = await client.post("/v1/operator/collectors", headers=OPS, json=body)
    assert r.status_code == 201 and r.json()["notified"] == ["email", "push"], r.text
    [mail] = await welcomes(resend, email, "welcome_collector")
    assert "recolector de Campus Robledo" in mail["text"]
    assert "Abrir recolección" in mail["text"]
    assert settings.android_apk_url in mail["text"]
    assert "/guia#recolectores" in mail["text"]
    async with app.state.maker() as db:
        pushes = list(
            await db.scalars(
                select(Notification).where(
                    Notification.resident_id == uuid.UUID(worker["id"]),
                    Notification.kind == "role_granted",
                )
            )
        )
    # The installed app opens Cuenta, where the collector's button is.
    assert [p.data["url"] for p in pushes] == ["/account"]

    # Renaming an active collector tells no one again.
    r = await client.post("/v1/operator/collectors", headers=OPS, json={**body, "name": "Juan P."})
    assert r.status_code == 201 and r.json()["notified"] == []

    # Someone with neither an email nor the app: the console has to say "tell them yourself".
    quiet = await sign_in(client, settings)
    r = await client.post(
        "/v1/operator/collectors", headers=OPS, json={"address": quiet["address"], "name": "Q"}
    )
    assert r.status_code == 201 and r.json()["notified"] == []


async def test_a_merchant_is_told_how_to_charge(client, resend, settings):
    shop = await sign_in(client, settings)
    email = f"tienda-{uuid.uuid4().hex[:6]}@zyrcle.test"
    await with_email(client, resend, settings, shop, email)
    r = await client.post(
        "/v1/operator/merchants",
        headers=OPS,
        json={"address": shop["address"], "name": "Cafetería Central", "nit": "900123"},
    )
    assert r.status_code == 201 and r.json()["notified"] == ["email"], r.text
    [mail] = await welcomes(resend, email, "welcome_merchant")
    assert mail["subject"] == "Cafetería Central ya cobra con Zyrcle"
    assert "Abrir comercio" in mail["text"] and "/guia#comercios" in mail["text"]


async def test_center_staff_are_told_where_their_portal_is(client, resend):
    center = (
        await client.post("/v1/operator/centers", headers=OPS, json={"name": "Reciclados Sur"})
    ).json()
    email = f"bascula-{uuid.uuid4().hex[:6]}@centro.test"
    r = await client.post(
        f"/v1/operator/centers/{center['id']}/users",
        headers=OPS,
        json={"email": email, "name": "Rosa"},
    )
    assert r.status_code == 201 and r.json()["notified"] == ["email"], r.text
    [mail] = await welcomes(resend, email, "welcome_center")
    assert "portal de Reciclados Sur" in mail["text"]
    assert "https://zyrcle.deviego.xyz/center" in mail["text"]

    user_id = r.json()["id"]
    r = await client.patch(
        f"/v1/operator/center-users/{user_id}", headers=OPS, json={"active": False}
    )
    assert r.json()["notified"] == []


async def test_report_recipients_are_told_once_each(client, resend):
    host = (
        await client.post(
            "/v1/operator/hosts", headers=OPS, json={"name": "Colegio Sur", "kind": "public"}
        )
    ).json()
    a, b, c = (f"{n}-{uuid.uuid4().hex[:6]}@colegio.test" for n in ("rectoria", "ambiental", "c"))
    url = f"/v1/operator/hosts/{host['id']}/reporting"

    r = await client.put(url, headers=OPS, json={"monthly_report": True, "report_emails": [a, b]})
    assert r.status_code == 200 and r.json()["notified"] == [a, b], r.text
    [mail] = await welcomes(resend, a, "welcome_report")
    assert "certificado mensual de impacto de Colegio Sur" in mail["text"]
    assert "/guia#instituciones" in mail["text"]

    # Adding a third tells only the third.
    r = await client.put(
        url, headers=OPS, json={"monthly_report": True, "report_emails": [a, b, c]}
    )
    assert r.json()["notified"] == [c]
    await welcomes(resend, c, "welcome_report")
    # Switching the report off tells nobody; on again, nobody hears it twice.
    r = await client.put(url, headers=OPS, json={"monthly_report": False, "report_emails": [a]})
    assert r.json()["notified"] == []
    await client.put(url, headers=OPS, json={"monthly_report": True, "report_emails": [a, b, c]})
    await asyncio.sleep(0.6)
    assert [len(resend.to(x, kind="welcome_report")) for x in (a, b, c)] == [1, 1, 1]


async def test_a_participant_is_welcomed_once_with_what_the_web_can_and_cannot_do(
    app, client, resend, settings
):
    email = f"nueva-{uuid.uuid4().hex[:6]}@campus.test"
    key = Account.create()
    code = await code_for(client, resend, email)
    r = await client.post(
        "/v1/auth/email",
        json={"email": email, "code": code, **await browser_proof(client, settings, key)},
    )
    assert r.status_code == 200 and r.json()["created"], r.text
    [mail] = await welcomes(resend, email, "welcome_resident")
    assert mail["subject"] == "Te damos la bienvenida a Zyrcle"
    assert "Desde la web puedes ver tus depósitos" in mail["text"]
    assert settings.android_apk_url in mail["text"]

    # Signing in again is not a second welcome.
    code = await code_for(client, resend, email, app=app)
    r = await client.post("/v1/auth/email", json={"email": email, "code": code})
    assert r.status_code == 200, r.text
    assert len(resend.to(email, kind="welcome_resident")) == 1


async def test_a_phone_account_that_adds_its_email_hears_what_it_is_for(client, resend, settings):
    phone = await sign_in(client, settings)
    email = f"respaldo-{uuid.uuid4().hex[:6]}@campus.test"
    await with_email(client, resend, settings, phone, email)
    [mail] = await welcomes(resend, email, "welcome_resident")
    assert "respaldo de tu cuenta" in mail["text"]


async def test_every_sign_in_code_is_wiped_from_the_outbox_once_sent(app, client, resend):
    """The center portal's and the participants' codes were missing from the list of code kinds
    and stayed readable in email_message after they were sent."""
    center = (
        await client.post("/v1/operator/centers", headers=OPS, json={"name": "Acopio Norte"})
    ).json()
    staff = f"staff-{uuid.uuid4().hex[:6]}@centro.test"
    await client.post(
        f"/v1/operator/centers/{center['id']}/users",
        headers=OPS,
        json={"email": staff, "name": "S"},
    )
    student = f"codigo-{uuid.uuid4().hex[:6]}@campus.test"
    r = await client.post("/v1/center/login/code", json={"email": staff})
    assert r.status_code == 202, r.text
    await code_for(client, resend, student)
    await wait_for(lambda: resend.to(staff, kind="code_"), timeout=5)

    async def wiped() -> bool:
        async with app.state.maker() as db:
            rows = list(
                await db.scalars(
                    select(EmailMessage).where(
                        EmailMessage.to.in_([staff, student]),
                        EmailMessage.kind.in_(["code_center", "code_resident"]),
                    )
                )
            )
        return len(rows) == 2 and all(m.status == "sent" and m.text_body == "" for m in rows)

    await wait_for(wiped, timeout=5)


async def test_with_email_off_nobody_is_told_and_the_console_knows(app, client, settings):
    """No Resend key: the grant still works, and `notified` says no one heard."""
    original = settings.resend_api_key
    app.state.settings.resend_api_key = None
    try:
        email = f"sin-correo-{uuid.uuid4().hex[:6]}@zyrcle.test"
        r = await client.post(
            "/v1/operator/operators", headers=OPS, json={"email": email, "name": "Sin correo"}
        )
        assert r.status_code == 201 and r.json()["notified"] == [], r.text
    finally:
        app.state.settings.resend_api_key = original
    async with app.state.maker() as db:
        assert not await db.scalar(select(EmailMessage.id).where(EmailMessage.to == email))


def test_codes_expire_by_kind_prefix():
    from zyrcle_api.mail import is_code_kind

    assert all(map(is_code_kind, ["code_verify", "code_recover", "code_operator", "code_center"]))
    assert is_code_kind("code_resident")
    assert not any(map(is_code_kind, ["welcome_operator", "monthly_report", "alert"]))
