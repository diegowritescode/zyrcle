// The guide (docs/adr/0051): where each person's part of Zyrcle lives and how to get in. Before it,
// the app had no download link anywhere, the center portal and the console were reachable only by
// typing their address, and the only documentation was docs/ in the repository, written for the
// people who write the code. This page is the documentation for everyone else; the welcome emails
// link to its sections by their ids, so an id here is a link someone already has in their inbox.
import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
    BadgeCheck,
    Building2,
    Download,
    LayoutDashboard,
    Mail,
    MessageCircle,
    Recycle,
    Scale,
    Smartphone,
    Store,
    Truck,
    type LucideIcon,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BrandMark } from "@/components/brand/Logo";
import { ANDROID_APK_URL, ANDROID_RELEASES_URL, CONTACT_WHATSAPP } from "@/lib/config";

type Part = { id: string; icon: LucideIcon; who: string; where: string };

/** The table of contents, in the order of the page. The ids are linked from the welcome emails. */
const PARTS: Part[] = [
    { id: "participantes", icon: Recycle, who: "Reciclo en el campus", where: "App de Android y web" },
    { id: "recolectores", icon: Truck, who: "Recolecto las bolsas", where: "App de Android" },
    { id: "comercios", icon: Store, who: "Tengo una tienda en el campus", where: "App de Android" },
    { id: "instituciones", icon: Building2, who: "Represento una institución", where: "Correo y web" },
    { id: "centros", icon: Scale, who: "Compro el material", where: "Portal de centros" },
    { id: "operadores", icon: LayoutDashboard, who: "Soy del equipo de Zyrcle", where: "Consola" },
];

function Steps({ items }: { items: ReactNode[] }) {
    return (
        <ol className="mt-5 space-y-4">
            {items.map((item, i) => (
                <li key={i} className="flex gap-4">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#17301f] font-mono text-xs font-semibold text-[#a3e635]">
                        {i + 1}
                    </span>
                    <span className="pt-0.5 leading-relaxed text-[#2a3d30]">{item}</span>
                </li>
            ))}
        </ol>
    );
}

function Section({
    id,
    icon: Icon,
    eyebrow,
    title,
    where,
    children,
}: {
    id: string;
    icon: LucideIcon;
    eyebrow: string;
    title: ReactNode;
    where: string;
    children: ReactNode;
}) {
    return (
        <section id={id} className="scroll-mt-24 border-t border-[#102117]/10 py-12 first:border-t-0 first:pt-2">
            <div className="flex flex-wrap items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#84cc16]/20 text-eco-forest-dark">
                    <Icon className="h-5 w-5" />
                </span>
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-eco-forest">{eyebrow}</p>
                <span className="rounded-full border border-[#102117]/15 px-3 py-1 text-xs font-medium text-[#2a3d30]">{where}</span>
            </div>
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#102117] sm:text-4xl">{title}</h2>
            <div className="mt-2 max-w-2xl text-[1.02rem]">{children}</div>
        </section>
    );
}

function Action({ href, to, children, primary, icon: Icon }: { href?: string; to?: string; children: ReactNode; primary?: boolean; icon?: LucideIcon }) {
    const cls = primary
        ? "inline-flex items-center gap-2 rounded-full bg-eco-forest-dark px-5 py-3 font-semibold text-white hover:bg-eco-forest"
        : "inline-flex items-center gap-2 rounded-full border border-[#102117]/20 px-5 py-3 font-semibold text-[#102117] hover:bg-white";
    const body = (
        <>
            {Icon ? <Icon className="h-4 w-4" /> : null}
            {children}
        </>
    );
    return to ? (
        <Link to={to} className={cls}>
            {body}
        </Link>
    ) : (
        <a href={href} className={cls}>
            {body}
        </a>
    );
}

function Actions({ children }: { children: ReactNode }) {
    return <div className="mt-7 flex flex-wrap gap-3">{children}</div>;
}

function P({ children }: { children: ReactNode }) {
    return <p className="mt-4 leading-relaxed text-[#2a3d30]">{children}</p>;
}

function Note({ children }: { children: ReactNode }) {
    return <p className="mt-5 rounded-2xl bg-[#eef2e6] p-4 text-sm leading-relaxed text-[#2a3d30]">{children}</p>;
}

const Guide = () => {
    const { hash } = useLocation();
    // The router does not scroll to a fragment on its own; a link from an email lands on its section.
    useEffect(() => {
        if (!hash) return;
        document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
    }, [hash]);

    return (
        <div className="flex min-h-screen flex-col bg-[#f6f7f1]">
            <Navbar />

            <header className="relative overflow-hidden bg-[#17301f] text-[#eef5ea]">
                <div className="container relative z-10 mx-auto px-4 py-14 sm:py-20">
                    <p className="flex items-center gap-3 font-mono text-xs uppercase tracking-[0.14em] text-[#a3e635]">
                        <span className="h-0.5 w-6 rounded bg-[#a3e635]" /> Guía
                    </p>
                    <h1 className="mt-5 max-w-3xl font-display text-4xl font-extrabold leading-[0.98] tracking-tight sm:text-6xl">
                        Qué hace cada quien <span className="font-serif text-[1.06em] font-normal italic text-[#a3e635]">en Zyrcle.</span>
                    </h1>
                    <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#cfe0cc]">
                        Zyrcle tiene varias partes: una app para quien recicla, recolecta o vende en el campus, un portal para los centros de acopio y una consola para el
                        equipo. Busca la tuya.
                    </p>
                    <nav aria-label="Partes de Zyrcle" className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {PARTS.map(({ id, icon: Icon, who, where }) => (
                            <a
                                key={id}
                                href={`#${id}`}
                                className="group flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition-colors hover:border-[#a3e635]/50 hover:bg-white/[0.08]"
                            >
                                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#a3e635]/15 text-[#a3e635]">
                                    <Icon className="h-5 w-5" />
                                </span>
                                <span>
                                    <span className="block font-semibold text-white">{who}</span>
                                    <span className="block text-sm text-[#9fb3a4]">{where}</span>
                                </span>
                            </a>
                        ))}
                    </nav>
                </div>
                <BrandMark className="pointer-events-none absolute -bottom-28 -right-24 h-[420px] w-[420px] text-[#a3e635] opacity-[0.1]" />
            </header>

            <main className="container mx-auto flex-grow px-4 py-10 lg:grid lg:grid-cols-[220px_1fr] lg:gap-14">
                <aside className="hidden lg:block">
                    <nav aria-label="En esta página" className="sticky top-24 space-y-1 text-sm">
                        <p className="mb-3 font-mono text-xs uppercase tracking-[0.14em] text-eco-forest">En esta página</p>
                        {[...PARTS.map((p) => ({ id: p.id, label: p.who })), { id: "instalar", label: "Instalar la app" }, { id: "verificar", label: "Verificar un certificado" }, { id: "correos", label: "Los correos de Zyrcle" }].map(
                            (s) => (
                                <a key={s.id} href={`#${s.id}`} className="block rounded-lg px-3 py-1.5 text-[#2a3d30] hover:bg-white hover:text-[#102117]">
                                    {s.label}
                                </a>
                            ),
                        )}
                    </nav>
                </aside>

                <div className="min-w-0">
                    <Section id="participantes" icon={Recycle} eyebrow="Si reciclas" where="App de Android y web" title="Recicla y cobra por cada gramo.">
                        <P>Para estudiantes y personal del campus. Tu cuenta vive en tu teléfono: no necesitas saber nada de cripto ni tener otra billetera.</P>
                        <Steps
                            items={[
                                <>
                                    Descarga la app e instálala. Es solo para Android por ahora: abajo está <a className="font-semibold underline" href="#instalar">cómo instalarla</a>.
                                </>,
                                "Ábrela y tu cuenta queda creada. En Cuenta, agrega tu correo: si pierdes el teléfono, con él recuperas la cuenta en uno nuevo.",
                                "Reserva un turno en Turnos, o llega a un punto de reciclaje del campus y entra si hay cupo.",
                                "Toca Reciclar ahora, escanea el código QR del contenedor, elige el material y deposita.",
                                "El contenedor pesa y revisa lo que entra. Si todo cuadra, te llega un anticipo en segundos, y el resto de tu parte cuando el centro de acopio compra el material.",
                                "Gasta tu saldo en las tiendas del campus: escanea con la app el QR que te muestra la tienda. 1 ZYR vale 1 peso.",
                            ]}
                        />
                        <Note>
                            También puedes entrar desde la web con tu correo, para ver tus depósitos y depositar desde el computador. Pagar en una tienda necesita la app, porque
                            la llave de tu cuenta está en el teléfono.
                        </Note>
                        <Actions>
                            <Action href={ANDROID_APK_URL} primary icon={Download}>
                                Descargar la app
                            </Action>
                            <Action to="/entrar">Entrar en la web</Action>
                        </Actions>
                    </Section>

                    <Section id="instalar" icon={Smartphone} eyebrow="Instalar la app" where="Android" title="La app todavía no está en Google Play.">
                        <P>Por eso se instala desde un archivo. Son cuatro pasos y solo se hace una vez.</P>
                        <Steps
                            items={[
                                "Desde tu celular Android, toca Descargar la app. Baja un archivo llamado zyrcle.apk.",
                                "Ábrelo desde la notificación o desde Descargas. Android te va a pedir permiso para instalar apps desde tu navegador: acéptalo solo para esto.",
                                "Toca Instalar. Si aparece Play Protect, toca Instalar de todos modos: sale porque la app aún no está en la tienda.",
                                <>
                                    Para actualizarla, descarga el archivo nuevo e instálalo encima. <strong>No la desinstales primero</strong>: desinstalarla borra la llave de tu cuenta
                                    en ese teléfono, y recuperarla con tu correo toma 48 horas.
                                </>,
                            ]}
                        />
                        <Note>¿Tienes iPhone? Todavía no hay app para iPhone. Desde la web puedes entrar con tu correo para ver tus depósitos y depositar.</Note>
                        <Actions>
                            <Action href={ANDROID_APK_URL} primary icon={Download}>
                                Descargar la app
                            </Action>
                            <Action href={ANDROID_RELEASES_URL}>Ver todas las versiones</Action>
                        </Actions>
                    </Section>

                    <Section id="recolectores" icon={Truck} eyebrow="Si recolectas" where="App de Android" title="Lleva las bolsas y cobra el 15 % de cada venta.">
                        <P>
                            El equipo de Zyrcle te nombra recolector desde la consola, y te llega un correo y un aviso en la app. Desde ese momento, en Cuenta aparece el botón
                            Abrir recolección.
                        </P>
                        <Steps
                            items={[
                                "Cuando un punto se está llenando, te llega un aviso.",
                                "En el punto, toca Escanear contenedor y escanea su QR: el contenedor se abre.",
                                "Escanea una bolsa, saca de ese material y toca Listo. El contenedor pesa lo que sacaste. Repite con cada material.",
                                "Toca Terminar y cerrar, y lleva las bolsas al centro de acopio.",
                                "Cuando el centro compra una bolsa tuya, te llega el 15 % de esa venta.",
                            ]}
                        />
                    </Section>

                    <Section id="comercios" icon={Store} eyebrow="Si tienes una tienda" where="App de Android" title="Cobra con un QR y cambia a pesos cuando quieras.">
                        <P>
                            El equipo de Zyrcle registra tu tienda con su NIT, y te llega un correo y un aviso en la app. En Cuenta aparece el botón Abrir comercio, y tu tienda
                            sale en la lista de lugares donde la gente puede gastar.
                        </P>
                        <Steps
                            items={[
                                "Para cobrar, escribe el valor y toca Generar QR. El cliente lo escanea con su app y el pago te llega al instante.",
                                "Para cambiar a pesos, escribe cuánto y toca Solicitar el cambio. El equipo de Zyrcle te transfiere a tu cuenta bancaria.",
                                "Para la contabilidad, descarga tus cobros en Excel o CSV.",
                            ]}
                        />
                    </Section>

                    <Section id="instituciones" icon={Building2} eyebrow="Si eres una institución" where="Correo y web" title="Hospeda los puntos y recibe un certificado cada mes.">
                        <P>Para universidades y conjuntos que tienen contenedores de Zyrcle en sus sedes.</P>
                        <Steps
                            items={[
                                "Cada mes llega por correo el certificado de impacto, con el PDF adjunto: los kilos vendidos a un reciclador, por material, y el CO₂e evitado. Un mes sin ventas no trae certificado.",
                                "Cualquiera puede verificar ese certificado en la web, sin pedirnos nada: el navegador lo compara con lo que quedó escrito en la cadena.",
                                "La institución recibe el 10 % de cada venta del material de sus sedes.",
                                "El equipo de Zyrcle te pasa los datos del año en Excel, listos para UI GreenMetric, y puede fijar una meta mensual por sede.",
                            ]}
                        />
                        <Actions>
                            <Action to="/sites">Ver las sedes y sus certificados</Action>
                            {CONTACT_WHATSAPP ? (
                                <Action href={`https://wa.me/${CONTACT_WHATSAPP}`} icon={MessageCircle}>
                                    Hablemos de un piloto
                                </Action>
                            ) : null}
                        </Actions>
                    </Section>

                    <Section id="centros" icon={Scale} eyebrow="Si eres un centro de acopio" where="Portal de centros" title="Registra cada compra desde el celular.">
                        <P>El equipo de Zyrcle le da acceso a tu correo, y te llega un correo con el enlace al portal.</P>
                        <Steps
                            items={[
                                "Entra al portal con tu correo. No hay contraseña: te mandamos un código de 6 dígitos.",
                                "Cuando compres bolsas de Zyrcle, registra la compra: el peso de tu báscula, lo que pagaste y una foto del tiquete.",
                                "Zyrcle la revisa contra sus propios pesos y te muestra si la aceptó.",
                            ]}
                        />
                        <Actions>
                            <Action to="/center" primary>
                                Abrir el portal
                            </Action>
                        </Actions>
                    </Section>

                    <Section id="operadores" icon={LayoutDashboard} eyebrow="Si eres del equipo" where="Consola" title="Todo lo que pasa, en un solo lugar.">
                        <P>
                            En la consola se revisan los depósitos dudosos, se registran recolecciones y ventas, se nombra a recolectores, tiendas y personal de los centros, y se
                            ve si el sistema está sano. Un administrador da acceso a otras personas, y a cada una le llega un correo.
                        </P>
                        <Steps
                            items={[
                                "Entra con tu correo: te mandamos un código de 6 dígitos.",
                                "Cuando nombres a alguien, la consola te dice si le llegó el aviso por correo o en la app. Si no, díselo tú.",
                                "Los cambios de administración de la cadena los firman 2 de 3 personas en la página de multifirma.",
                            ]}
                        />
                        <Actions>
                            <Action to="/console" primary>
                                Abrir la consola
                            </Action>
                            <Action to="/multisig">Multifirma</Action>
                        </Actions>
                    </Section>

                    <Section id="verificar" icon={BadgeCheck} eyebrow="Para cualquiera" where="Web" title="Verifica un certificado sin pedirle permiso a nadie.">
                        <P>
                            Cada certificado tiene su propia página, a la que lleva el código QR del PDF. Al abrirla, tu navegador recalcula la huella de cada depósito y la compara
                            con la que quedó escrita en ZyrcleChain. Si alguien cambiara un número, no cuadraría.
                        </P>
                        <Actions>
                            <Action to="/sites">Ver los certificados</Action>
                        </Actions>
                    </Section>

                    <Section id="correos" icon={Mail} eyebrow="Para cualquiera" where="Correo" title="Los correos que te puede mandar Zyrcle.">
                        <Steps
                            items={[
                                "Un código de 6 dígitos cuando pides entrar. Vence en 10 minutos.",
                                "Una bienvenida cuando creas tu cuenta o cuando el equipo te da un papel: recolector, tienda, centro de acopio o equipo. Trae el enlace a tu parte.",
                                "Avisos cuando tu cuenta pasa a otro teléfono, para que puedas cancelarlo si no fuiste tú.",
                                "El certificado mensual, si tu institución lo recibe.",
                            ]}
                        />
                        <Note>
                            Zyrcle nunca te va a pedir tu código por teléfono, chat o correo. Los correos salen de una dirección que termina en @zyrcle.deviego.xyz.
                        </Note>
                    </Section>
                </div>
            </main>

            <Footer />
        </div>
    );
};

export default Guide;
