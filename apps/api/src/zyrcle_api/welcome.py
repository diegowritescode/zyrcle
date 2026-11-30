"""Welcome messages: when someone gets a part in Zyrcle, they are told it exists and where it is
(docs/adr/0051).

Before these, a person named collector, merchant, operator or center staff learned nothing: the
only email they could get was a sign-in code, and only after finding the page on their own. Each
message here says what the part is, where it lives, and how to get in, with one link.

They go through the same outboxes as everything else (mail.py, notifications.py), in the
transaction that granted the part, so a grant that rolls back sends nothing. Each function returns
the channels it used ("email", "push"), and the console shows the operator who was told and how:
someone with no email and no app has to be told in person, and the console says so.

A part granted again on the same day is not welcomed twice (the dedupe key carries the date), so a
double click or a quick off-and-on sends one message. The participant's own welcome and the one to
an institution's report recipients are sent once ever.
"""

import hashlib
import uuid
from datetime import datetime
from typing import Literal

from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from .config import Settings
from .mail import enqueue_email, render_html
from .models import CenterUser, Host, PushToken, Resident
from .models import Operator as OperatorRow
from .notifications import enqueue as enqueue_push

Channel = Literal["email", "push"]

GUIDE = "/guia"


def guide_url(settings: Settings, section: str) -> str:
    return f"{settings.public_web_url.rstrip('/')}{GUIDE}#{section}"


def web_url(settings: Settings, path: str) -> str:
    return f"{settings.public_web_url.rstrip('/')}{path}"


def _app_line(settings: Settings) -> str:
    return (
        "¿Todavía no tienes la app? Es solo para Android por ahora y se descarga desde "
        f"{settings.android_apk_url}. La guía explica cómo instalarla."
    )


async def _email(
    db: AsyncSession,
    settings: Settings,
    *,
    to: str,
    kind: str,
    dedupe_key: str,
    subject: str,
    title: str,
    lines: list[str],
    action: tuple[str, str],
    footer: str,
    now: datetime,
) -> bool:
    if not settings.email_enabled:
        return False
    label, url = action
    text = "\n\n".join([*lines, f"{label}: {url}", footer])
    await enqueue_email(
        db,
        to=to,
        kind=kind,
        dedupe_key=dedupe_key,
        subject=subject,
        text=text,
        html_body=render_html(title, lines, footer=footer, action=action),
        now=now,
    )
    return True


async def _has_app(db: AsyncSession, resident_id: uuid.UUID) -> bool:
    """Whether a push can reach them: an installed app that registered for notifications."""
    return bool(
        await db.scalar(
            select(
                exists().where(
                    PushToken.resident_id == resident_id, PushToken.disabled_at.is_(None)
                )
            )
        )
    )


# ----------------------------------------------------------------------------------- participants

RESIDENT_FOOTER = (
    "Recibes este correo porque esta dirección quedó en una cuenta de Zyrcle. Si no fuiste tú, "
    "ignóralo."
)


async def welcome_resident(
    db: AsyncSession,
    settings: Settings,
    resident: Resident,
    *,
    source: Literal["web", "phone"],
    now: datetime,
) -> list[Channel]:
    """The first time an account gets a verified email: created on the web with an emailed code,
    or a phone account that added its recovery email. Once per account, ever."""
    if not resident.email:
        return []
    steps = [
        "Así funciona: escaneas el código QR del contenedor, depositas, y el contenedor pesa y "
        "revisa el material. Si todo cuadra, te llega un anticipo en segundos, y el resto de tu "
        "parte cuando el material se vende.",
    ]
    if source == "web":
        lines = [
            "Tu cuenta de Zyrcle quedó lista con este correo.",
            *steps,
            "Desde la web puedes ver tus depósitos y depositar. Para gastar lo que ganas en las "
            "tiendas del campus necesitas la app.",
            _app_line(settings),
        ]
    else:
        lines = [
            "Este correo quedó como respaldo de tu cuenta de Zyrcle: si pierdes el teléfono, con "
            "él recuperas la cuenta en uno nuevo.",
            *steps,
            "También puedes entrar desde la web con este correo para ver tus depósitos.",
        ]
    sent = await _email(
        db,
        settings,
        to=resident.email,
        kind="welcome_resident",
        dedupe_key=f"welcome_resident:{resident.id}",
        subject="Te damos la bienvenida a Zyrcle",
        title="Ya tienes tu cuenta",
        lines=lines,
        action=("Ver la guía", guide_url(settings, "participantes")),
        footer=RESIDENT_FOOTER,
        now=now,
    )
    return ["email"] if sent else []


# ---------------------------------------------------------- roles the operator gives a participant

ROLE_FOOTER = (
    "Recibes este correo porque el equipo de Zyrcle te dio este papel. Si no lo esperabas, "
    "avísale al equipo de Zyrcle."
)


async def welcome_collector(
    db: AsyncSession,
    settings: Settings,
    resident: Resident,
    *,
    host_name: str | None,
    now: datetime,
) -> list[Channel]:
    where = f" de {host_name}" if host_name else ""
    channels: list[Channel] = []
    lines = [
        f"El equipo de Zyrcle te nombró recolector{where}.",
        "Tu trabajo es vaciar los contenedores y llevar las bolsas al centro de acopio. Cada "
        "bolsa ya sale pesada por el contenedor, y por cada bolsa tuya que se vende recibes el "
        "15 % de esa venta.",
        "Todo se hace desde la app: en Cuenta tocas Abrir recolección, escaneas el QR del "
        "contenedor, se abre, y vas llenando una bolsa por material. Te avisamos cuando un punto "
        "se está llenando.",
        _app_line(settings),
    ]
    if resident.email and await _email(
        db,
        settings,
        to=resident.email,
        kind="welcome_collector",
        dedupe_key=f"welcome_collector:{resident.id}:{now.date()}",
        subject="Ahora eres recolector en Zyrcle",
        title="Ahora eres recolector",
        lines=lines,
        action=("Cómo se recolecta", guide_url(settings, "recolectores")),
        footer=ROLE_FOOTER,
        now=now,
    ):
        channels.append("email")
    if await _has_app(db, resident.id):
        await enqueue_push(
            db,
            resident_id=resident.id,
            kind="role_granted",
            dedupe_key=f"role_granted:collector:{resident.id}:{now.date()}",
            title="Ahora eres recolector",
            body="Abre Cuenta y toca Abrir recolección.",
            data={"url": "/account"},
            now=now,
        )
        channels.append("push")
    return channels


async def welcome_merchant(
    db: AsyncSession,
    settings: Settings,
    resident: Resident,
    *,
    name: str,
    now: datetime,
) -> list[Channel]:
    channels: list[Channel] = []
    lines = [
        f"El equipo de Zyrcle registró a {name} como comercio del campus.",
        "Desde la app cobras con un código QR: en Cuenta tocas Abrir comercio, escribes el "
        "valor, quien paga lo escanea con su app, y lo recibes al instante.",
        "Cuando quieras, cambias lo recibido a pesos desde la misma app, y el equipo de Zyrcle "
        "te lo transfiere. También puedes descargar tus ventas en un archivo para la "
        "contabilidad.",
        _app_line(settings),
    ]
    if resident.email and await _email(
        db,
        settings,
        to=resident.email,
        kind="welcome_merchant",
        dedupe_key=f"welcome_merchant:{resident.id}:{now.date()}",
        subject=f"{name} ya cobra con Zyrcle",
        title="Tu comercio ya cobra con Zyrcle",
        lines=lines,
        action=("Cómo se cobra", guide_url(settings, "comercios")),
        footer=ROLE_FOOTER,
        now=now,
    ):
        channels.append("email")
    if await _has_app(db, resident.id):
        await enqueue_push(
            db,
            resident_id=resident.id,
            kind="role_granted",
            dedupe_key=f"role_granted:merchant:{resident.id}:{now.date()}",
            title="Tu comercio ya cobra con Zyrcle",
            body="Abre Cuenta y toca Abrir comercio para cobrar con un QR.",
            data={"url": "/account"},
            now=now,
        )
        channels.append("push")
    return channels


# ------------------------------------------------------------------------ people outside the app

SIGN_IN_LINE = (
    "Para entrar no hay contraseña: escribes este correo y te mandamos un código de 6 dígitos."
)


async def welcome_operator(
    db: AsyncSession, settings: Settings, op: OperatorRow, *, now: datetime
) -> list[Channel]:
    admin = op.role == "admin"
    lines = [
        f"Ahora eres {'administrador' if admin else 'operador'} de Zyrcle.",
        "Desde la consola revisas los depósitos dudosos, registras recolecciones y ventas, y ves "
        "si todo el sistema está sano.",
        *(
            ["Como administrador también das acceso a la consola a otras personas."]
            if admin
            else []
        ),
        SIGN_IN_LINE,
    ]
    sent = await _email(
        db,
        settings,
        to=op.email,
        kind="welcome_operator",
        dedupe_key=f"welcome_operator:{op.id}:{now.date()}",
        subject="Ya tienes acceso a la consola de Zyrcle",
        title="Ya tienes acceso a la consola",
        lines=lines,
        action=("Abrir la consola", web_url(settings, "/console")),
        footer=(
            "Recibes este correo porque un administrador de Zyrcle te dio acceso. Si no lo "
            "esperabas, avísale al equipo."
        ),
        now=now,
    )
    return ["email"] if sent else []


async def welcome_center_user(
    db: AsyncSession, settings: Settings, user: CenterUser, *, center_name: str, now: datetime
) -> list[Channel]:
    lines = [
        f"Ya tienes acceso al portal de {center_name} en Zyrcle.",
        "Ahí registras cada compra de material que viene de Zyrcle: el peso de tu báscula, lo que "
        "pagaste y una foto del tiquete. Zyrcle la revisa y te avisa si la acepta.",
        SIGN_IN_LINE,
    ]
    sent = await _email(
        db,
        settings,
        to=user.email,
        kind="welcome_center",
        dedupe_key=f"welcome_center:{user.id}:{now.date()}",
        subject=f"Tu acceso al portal de {center_name} en Zyrcle",
        title="Ya tienes acceso al portal",
        lines=lines,
        action=("Abrir el portal", web_url(settings, "/center")),
        footer=(
            "Recibes este correo porque el equipo de Zyrcle le dio acceso a esta dirección. Si no "
            "lo esperabas, avísale al equipo."
        ),
        now=now,
    )
    return ["email"] if sent else []


REPORT_FOOTER = (
    "Recibe este correo porque el equipo de Zyrcle puso esta dirección en el informe mensual de su "
    "institución. Para dejar de recibirlo o cambiar a quién llega, escríbale al equipo de Zyrcle."
)


async def welcome_report_recipients(
    db: AsyncSession, settings: Settings, host: Host, emails: list[str], *, now: datetime
) -> list[str]:
    """Tell each address newly added to a host's monthly report what it will get. Once per host and
    address, ever. Returns the addresses written to the outbox."""
    told: list[str] = []
    lines = [
        f"Desde ahora esta dirección recibe el certificado mensual de impacto de {host.name}: los "
        "kilos de material vendidos a un reciclador, por material, y el CO2e evitado.",
        "Llega en los primeros días de cada mes con el PDF adjunto, y cualquiera puede verificarlo "
        "en la web sin pedirnos nada. Un mes en que no se vendió material no trae certificado.",
    ]
    for email in emails:
        digest = hashlib.sha256(email.encode()).hexdigest()[:16]
        if await _email(
            db,
            settings,
            to=email,
            kind="welcome_report",
            dedupe_key=f"welcome_report:{host.id}:{digest}",
            subject=f"{host.name} recibirá el certificado mensual de Zyrcle",
            title="Su certificado mensual de impacto",
            lines=lines,
            action=("Qué recibe una institución", guide_url(settings, "instituciones")),
            footer=REPORT_FOOTER,
            now=now,
        ):
            told.append(email)
    return told
