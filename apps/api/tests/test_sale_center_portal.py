"""The collection center portal: staff sign in, register a purchase as a draft, the operator
rejects or accepts it, and the center sees it paid (docs/adr/0048).

Runs after test_sale, with the collection container (ctr-0004) it leaves.
"""

import base64
import uuid

import pytest
from sqlalchemy import select

from zyrcle_api.models import Bag, Notification, Site

from .helpers import OPS, headers, sign_in, wait_for, wait_state
from .test_centers import bin_site, new_center
from .test_chain_e2e import deposit
from .test_sale import fill_and_seal

pytestmark = pytest.mark.integration

PHOTO = {
    "image_base64": base64.b64encode(b"\xff\xd8\xff\xe0" + b"ticket" * 40).decode(),
    "media_type": "image/jpeg",
}


async def center_login(client, resend, email: str) -> dict:
    before = len(resend.to(email, kind="code_"))
    r = await client.post("/v1/center/login/code", json={"email": email})
    assert r.status_code == 202, r.text
    await wait_for(lambda: len(resend.to(email, kind="code_")) > before, timeout=5)
    r = await client.post(
        "/v1/center/login", json={"email": email, "code": resend.last_code(email)}
    )
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


async def center_with_staff(client, resend, app) -> tuple[dict, dict, str, str | None]:
    """A new center that the collection container's site sells to, and a signed-in staff member.
    Also returns the site and its previous center, to put back."""
    center = await new_center(client)
    site = await bin_site(app, "ctr-0004")
    async with app.state.maker() as db:
        before = await db.scalar(select(Site.center_id).where(Site.id == uuid.UUID(site)))
    previous = str(before) if before else None
    r = await client.put(
        f"/v1/operator/sites/{site}/center", headers=OPS, json={"center_id": center["id"]}
    )
    assert r.status_code == 200, r.text
    email = f"bascula-{uuid.uuid4().hex[:6]}@acopio.test"
    r = await client.post(
        f"/v1/operator/centers/{center['id']}/users",
        headers=OPS,
        json={"email": email, "name": "Báscula"},
    )
    assert r.status_code == 201 and r.json()["added_by"] == "token", r.text
    return center, await center_login(client, resend, email), site, previous


async def sealed_bag(client, settings, runner, collector, kind="pet") -> tuple[dict, dict, dict]:
    person = await sign_in(client, settings)
    s = await deposit(client, person, runner, kind, "pet_bottle", 6)
    await wait_state(client, person, s["id"], "verified")
    return person, s, await fill_and_seal(client, collector, runner, kind)


async def bag_status(app, code: str) -> str:
    async with app.state.maker() as db:
        return await db.scalar(select(Bag.status).where(Bag.code == code))


async def sold_notices(app, resident_id: str) -> int:
    async with app.state.maker() as db:
        rows = await db.scalars(
            select(Notification.id).where(
                Notification.kind == "deposit_sold",
                Notification.resident_id == uuid.UUID(resident_id),
            )
        )
        return len(list(rows))


async def test_a_center_registers_a_purchase_and_the_operator_rejects_then_accepts_it(
    app, client, settings, resend, chain_env, bin4, collector
):
    center, staff, site, previous = await center_with_staff(client, resend, app)
    try:
        me = (await client.get("/v1/center/me", headers=staff)).json()
        assert me["center"] == {"id": center["id"], "name": center["name"]}
        person, _, bag = await sealed_bag(client, settings, bin4, collector)

        # The center sees the bag by code and material only: never Zyrcle's weight.
        listed = (await client.get("/v1/center/bags", headers=staff)).json()
        mine = next(b for b in listed if b["code"] == bag["code"])
        assert set(mine) == {"code", "material", "sealed_at"} and mine["material"] == "pet"

        purchase = {
            "ticket_ref": "AC-501",
            "bought_on": "2026-11-28",
            "lines": [{"bag": bag["qr"], "buyer_g": bag["grams"] + 20, "amount_cop": 1_800}],
            "photo": PHOTO,
        }
        r = await client.post("/v1/center/purchases", headers=staff, json=purchase)
        assert r.status_code == 201, r.text
        draft = r.json()
        assert draft["status"] == draft["stage"] == "draft" and draft["total_cop"] == 1_800
        assert draft["lines"][0]["bag"] == bag["code"]
        # Nothing has changed yet: the bag is still sealed and nobody was told.
        assert await bag_status(app, bag["code"]) == "sealed"
        assert await sold_notices(app, person["id"]) == 0
        # A bag is in one open draft at most, and leaves the list meanwhile.
        r = await client.post(
            "/v1/center/purchases", headers=staff, json={**purchase, "ticket_ref": "AC-502"}
        )
        assert r.status_code == 409
        listed = (await client.get("/v1/center/bags", headers=staff)).json()
        assert bag["code"] not in [b["code"] for b in listed]

        # The operator sees the draft with Zyrcle's weight beside the center's, and the photo.
        queue = (await client.get("/v1/operator/purchases?status=draft", headers=OPS)).json()
        seen = next(p for p in queue if p["id"] == draft["id"])
        assert seen["center_name"] == center["name"]
        assert seen["lines"][0]["bag_g"] == bag["grams"]
        r = await client.get(
            f"/v1/operator/ticket-scans/{seen['ticket_scan_id']}/image", headers=OPS
        )
        assert r.status_code == 200 and r.content.startswith(b"\xff\xd8")

        # Rejected with a reason the center sees; the bag is free again.
        r = await client.post(
            f"/v1/operator/purchases/{draft['id']}/reject",
            headers=OPS,
            json={"reason": "El número del tiquete no se lee en la foto"},
        )
        assert r.status_code == 200 and r.json()["status"] == "rejected"
        back = (await client.get(f"/v1/center/purchases/{draft['id']}", headers=staff)).json()
        assert back["stage"] == "rejected" and "no se lee" in back["reason"]
        listed = (await client.get("/v1/center/bags", headers=staff)).json()
        assert bag["code"] in [b["code"] for b in listed]

        # Sent again and accepted: the sale is recorded as the console would.
        r = await client.post(
            "/v1/center/purchases", headers=staff, json={**purchase, "ticket_ref": "AC-503"}
        )
        assert r.status_code == 201, r.text
        second = r.json()
        r = await client.post(f"/v1/operator/purchases/{second['id']}/accept", headers=OPS)
        assert r.status_code == 200, r.text
        sale = r.json()["sale"]
        assert sale["status"] == "recorded" and sale["center_id"] == center["id"]
        assert sale["buyer"] == center["name"] and sale["recorded_by"] == "token"
        assert sale["ticket_ref"] == "AC-503" and sale["sold_on"] == "2026-11-28"
        assert sale["lines"][0]["buyer_g"] == bag["grams"] + 20
        assert await sold_notices(app, person["id"]) == 1
        assert await bag_status(app, bag["code"]) == "sold"
        r = await client.post(f"/v1/operator/purchases/{second['id']}/accept", headers=OPS)
        assert r.status_code == 409  # once
        history = (await client.get("/v1/center/purchases", headers=staff)).json()
        assert [p["ticket_ref"] for p in history[:2]] == ["AC-503", "AC-501"]
        assert history[0]["stage"] == "accepted"

        # The usual bank match; the center then sees it paid.
        r = await client.post(
            f"/v1/operator/sales/{sale['id']}/confirm",
            headers=OPS,
            json={"bank_ref": "BANCO-AC-503", "received_cop": 1_800},
        )
        assert r.status_code == 200, r.text
        paid = (await client.get(f"/v1/center/purchases/{second['id']}", headers=staff)).json()
        assert paid["stage"] == "paid" and paid["paid_at"]
    finally:
        await client.put(
            f"/v1/operator/sites/{site}/center", headers=OPS, json={"center_id": previous}
        )


async def test_a_center_only_reaches_its_own_bags_and_its_own_door(
    app, client, settings, resend, chain_env, bin4, collector
):
    center, staff, site, previous = await center_with_staff(client, resend, app)
    try:
        _, _, bag = await sealed_bag(client, settings, bin4, collector)
        other, rival, _, _ = await center_with_staff(client, resend, app)
        # The site now sells to `other`: the first center can no longer buy its bag.
        purchase = {
            "ticket_ref": "X-1",
            "bought_on": "2026-11-28",
            "lines": [{"bag": bag["code"], "buyer_g": 100, "amount_cop": 500}],
            "photo": PHOTO,
        }
        r = await client.post("/v1/center/purchases", headers=staff, json=purchase)
        assert r.status_code == 409 and "can buy" in r.text
        assert bag["code"] not in [
            b["code"] for b in (await client.get("/v1/center/bags", headers=staff)).json()
        ]
        mine = (await client.post("/v1/center/purchases", headers=rival, json=purchase)).json()
        # Another center's purchase is not found from here.
        r = await client.get(f"/v1/center/purchases/{mine['id']}", headers=staff)
        assert r.status_code == 404

        # Tokens never cross: operators, participants and centers each have their own door.
        person = await sign_in(client, settings)
        assert (await client.get("/v1/center/me", headers=OPS)).status_code == 401
        assert (await client.get("/v1/center/me", headers=headers(person))).status_code == 401
        assert (await client.get("/v1/operator/me", headers=staff)).status_code == 401
        assert (await client.get("/v1/me", headers=staff)).status_code == 401

        # An operator's code does not open the portal, even for the same address.
        email = f"doble-{uuid.uuid4().hex[:6]}@acopio.test"
        await client.post(
            "/v1/operator/operators", headers=OPS, json={"email": email, "name": "Doble"}
        )
        await client.post(
            f"/v1/operator/centers/{center['id']}/users",
            headers=OPS,
            json={"email": email, "name": "Doble"},
        )
        await client.post("/v1/operator/login/code", json={"email": email})
        await wait_for(lambda: len(resend.to(email, kind="code_")) == 1, timeout=5)
        r = await client.post(
            "/v1/center/login", json={"email": email, "code": resend.last_code(email)}
        )
        assert r.status_code == 401

        # A stranger gets the same answer and no email.
        stranger = f"nadie-{uuid.uuid4().hex[:6]}@acopio.test"
        assert (
            await client.post("/v1/center/login/code", json={"email": stranger})
        ).status_code == 202
        assert resend.to(stranger) == []

        # Deactivating a staff member ends their session at once.
        users = (await client.get(f"/v1/operator/centers/{center['id']}/users", headers=OPS)).json()
        target = next(u for u in users if u["name"] == "Báscula")
        r = await client.patch(
            f"/v1/operator/center-users/{target['id']}", headers=OPS, json={"active": False}
        )
        assert r.status_code == 200 and r.json()["active"] is False
        assert (await client.get("/v1/center/me", headers=staff)).status_code == 401
        assert other["id"] != center["id"]
    finally:
        await client.put(
            f"/v1/operator/sites/{site}/center", headers=OPS, json={"center_id": previous}
        )
