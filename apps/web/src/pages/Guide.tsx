// The guide (docs/adr/0051): where each person's part of Zyrcle lives and how to get in. Before it,
// the app had no download link anywhere, the center portal and the console were reachable only by
// typing their address, and the only documentation was docs/ in the repository, written for the
// people who write the code. This page is the documentation for everyone else; the welcome emails
// link to its sections by their ids, so an id here is a link someone already has in their inbox.
//
// Each party's section says, in this order, what you need, the first step where there is one,
// how to ask for your part, and what happens next (docs/adr/0052). The first version told each
// party what happened once Zyrcle gave them a part, never how to ask for one or what to have first.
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
    Send,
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
    { id: "participantes", icon: Recycle, who: "Reciclo en el campus", where: "App de Android o web" },
    { id: "recolectores", icon: Truck, who: "Recolecto las bolsas", where: "App de Android" },
    { id: "comercios", icon: Store, who: "Tengo una tienda en el campus", where: "App de Android" },
    { id: "instituciones", icon: Building2, who: "Represento una institución", where: "Correo y web" },
    { id: "centros", icon: Scale, who: "Compro el material", where: "Portal web" },
    { id: "operadores", icon: LayoutDashboard, who: "Soy del equipo de Zyrcle", where: "Consola" },
];

function Steps({ items }: { items: ReactNode[] }) {
    return (
        <ol className="mt-4 space-y-4">
            {items.map((item, i) => (
                <li key={i} className="flex gap-4">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#17301f] font-mono text-xs font-semibold text-[#a3e635]">
                        {i + 1}
                    </span>
                    <span className="min-w-0 pt-0.5 leading-relaxed text-[#2a3d30]">{item}</span>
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

/** One stage of a party's way in: what you need, a step, what happens next. */
function Stage({ label, title, children }: { label: string; title?: string; children: ReactNode }) {
    return (
        <div className="mt-8 border-l-2 border-[#84cc16]/60 pl-4 sm:pl-5">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-eco-forest">{label}</p>
            {title ? <h3 className="mt-1 font-display text-xl font-extrabold tracking-tight text-[#102117]">{title}</h3> : null}
            {children}
        </div>
    );
}

function Action({ href, to, children, primary, icon: Icon }: { href?: string; to?: string; children: ReactNode; primary?: boolean; icon?: LucideIcon }) {
    const cls = primary
        ? "inline-flex items-center gap-2 rounded-full bg-eco-forest-dark px-5 py-3 font-semibold text-white hover:bg-eco-forest"
        : "inline-flex items-center gap-2 rounded-full border border-[#102117]/20 px-5 py-3 font-semibold text-[#102117] hover:bg-white";
    const body = (
        <>
            {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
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
    return <div className="mt-6 flex flex-wrap gap-3">{children}</div>;
}

function P({ children }: { children: ReactNode }) {
    return <p className="mt-3 leading-relaxed text-[#2a3d30]">{children}</p>;
}

function Note({ children }: { children: ReactNode }) {
    return <p className="mt-5 rounded-2xl bg-[#eef2e6] p-4 text-sm leading-relaxed text-[#2a3d30]">{children}</p>;
}

const howToInstall = (
    <a className="font-semibold underline" href="#instalar">
        cómo instalarla
    </a>
);

/** Paso 1 for every party that lives in the app. */
function InstallStep({ extra }: { extra?: ReactNode }) {
    return (
        <Stage label="Paso 1" title="Descarga la app y crea tu cuenta">
            <P>
                Descárgala desde tu celular Android: abajo está {howToInstall}. Al abrirla, tu cuenta queda creada. En Cuenta, agrega tu correo: si pierdes el teléfono, con él recuperas
                la cuenta en uno nuevo.
            </P>
            {extra}
            <Actions>
                <Action href={ANDROID_APK_URL} primary icon={Download}>
                    Descargar la app
                </Action>
            </Actions>
        </Stage>
    );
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
                        Zyrcle tiene varias partes: una app para quien recicla, recolecta o vende en el campus, un portal para los centros de acopio y una consola para el equipo. Busca la
                        tuya: cada una dice qué necesitas, cómo pedirla y qué pasa después.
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
                    <Section id="participantes" icon={Recycle} eyebrow="Si reciclas" where="App de Android o web" title="Recicla y cobra por cada gramo.">
                        <P>Para estudiantes y personal del campus. No necesitas saber nada de cripto ni tener otra billetera, y no tienes que pedirle permiso a nadie.</P>

                        <Stage label="Qué necesitas">
                            <P>
                                Un celular Android con la app de Zyrcle. ¿Tienes iPhone o prefieres el computador? Con tu correo y un navegador también puedes reciclar desde la web.
                            </P>
                        </Stage>

                        <InstallStep
                            extra={
                                <P>
                                    La primera vez, la app te pregunta qué quieres hacer en Zyrcle: elige reciclar. Desde la web, entra con tu correo: te mandamos un código de 6 dígitos y
                                    tu cuenta se crea ahí mismo.
                                </P>
                            }
                        />

                        <Stage label="Paso 2" title="Recicla">
                            <P>No hay nada que pedir: puedes reciclar desde el primer día.</P>
                            <Steps
                                items={[
                                    "Reserva un turno en Turnos, o llega a un punto de reciclaje del campus y entra si hay cupo.",
                                    "Toca Reciclar ahora, escanea el código QR del contenedor, elige el material y deposita.",
                                ]}
                            />
                        </Stage>

                        <Stage label="Después" title="Cobras y gastas">
                            <Steps
                                items={[
                                    "El contenedor pesa y revisa lo que entra. Si todo cuadra, te llega un anticipo en segundos, y el resto de tu parte cuando el centro de acopio compra el material.",
                                    "Gasta tu saldo en las tiendas del campus: escanea con la app el QR que te muestra la tienda. 1 ZYR vale 1 peso. Si no te alcanza, pagas con Zyrcle lo que tienes y el resto en efectivo o por Nequi.",
                                ]}
                            />
                            <Note>
                                Desde la web ves tus depósitos y puedes depositar desde el computador. Pagar en una tienda necesita la app, porque la llave de tu cuenta está en el teléfono.
                            </Note>
                        </Stage>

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
                        <Note>
                            ¿Tienes iPhone? Todavía no hay app para iPhone. Desde la web puedes entrar con tu correo para ver tus depósitos y reciclar. Recolectar y cobrar en una tienda
                            necesitan, por ahora, un celular Android.
                        </Note>
                        <Actions>
                            <Action href={ANDROID_APK_URL} primary icon={Download}>
                                Descargar la app
                            </Action>
                            <Action href={ANDROID_RELEASES_URL}>Ver todas las versiones</Action>
                        </Actions>
                    </Section>

                    <Section id="recolectores" icon={Truck} eyebrow="Si recolectas" where="App de Android" title="Lleva las bolsas y cobra el 15 % de cada venta.">
                        <P>Vacías los contenedores del campus en bolsas y las llevas al centro de acopio. Cada vez que el centro compra una bolsa tuya, te llega el 15 % de esa venta.</P>

                        <Stage label="Qué necesitas">
                            <P>Un celular Android con la app de Zyrcle, y un teléfono o WhatsApp donde el equipo te pueda escribir.</P>
                        </Stage>

                        <InstallStep />

                        <Stage label="Paso 2" title="Pídelo desde la app">
                            <P>
                                La primera vez que abres la app, te pregunta qué quieres hacer: toca <strong>Quiero recolectar</strong>. Si ya la tenías, ve a Cuenta y toca{" "}
                                <strong>Quiero recolectar</strong>. Escribe tu nombre, tu teléfono y para qué institución quieres recolectar.
                            </P>
                        </Stage>

                        <Stage label="Después" title="El equipo la revisa">
                            <P>
                                Si la aprueba, te llega un aviso en la app y un correo (si agregaste tu correo en Cuenta), y en Cuenta aparece el botón Abrir recolección. Si no la aprueba,
                                te dice por qué. Desde ahí:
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
                        </Stage>
                    </Section>

                    <Section id="comercios" icon={Store} eyebrow="Si tienes una tienda" where="App de Android" title="Cobra con un QR y cambia a pesos cuando quieras.">
                        <P>Para tiendas, cafeterías y papelerías dentro de un campus que tiene Zyrcle. La gente te paga con lo que ganó reciclando, y tú lo cambias a pesos.</P>

                        <Stage label="Qué necesitas">
                            <P>
                                Un celular Android con la app de Zyrcle, el NIT de la tienda y la cuenta bancaria donde quieres recibir los pesos. La tienda tiene que quedar en un campus que
                                tenga Zyrcle.
                            </P>
                        </Stage>

                        <InstallStep />

                        <Stage label="Paso 2" title="Pídelo desde la app">
                            <P>
                                La primera vez que abres la app, te pregunta qué quieres hacer: toca <strong>Tengo una tienda</strong>. Si ya la tenías, ve a Cuenta y toca{" "}
                                <strong>Tengo una tienda</strong>. Escribe el nombre de la tienda, su NIT, en qué campus y sede queda, su horario, qué vende, tu teléfono y la cuenta bancaria.
                            </P>
                            <Note>
                                La cuenta bancaria se guarda cifrada. Solo el equipo de Zyrcle ve el número completo, cuando te va a transferir, y queda registrado quién lo vio.
                            </Note>
                        </Stage>

                        <Stage label="Después" title="El equipo revisa el NIT y la tienda">
                            <P>
                                Si la aprueba, te llega un aviso en la app y un correo (si agregaste tu correo en Cuenta). En Cuenta aparece el botón Abrir comercio, y tu tienda sale en
                                Dónde gastar. Si no la aprueba, te dice por qué. Desde ahí:
                            </P>
                            <Steps
                                items={[
                                    "Para cobrar, escribe el valor y toca Generar QR. El cliente lo escanea con su app y el pago te llega al instante.",
                                    "Si al cliente no le alcanza el saldo, paga con Zyrcle lo que tiene y el resto te lo da en efectivo o por Nequi, por fuera de Zyrcle. La app les muestra a los dos cuánto falta.",
                                    "Para cambiar a pesos, escribe cuánto y toca Solicitar el cambio. Zyrcle te transfiere a la cuenta bancaria que registraste.",
                                    "Para la contabilidad, descarga tus cobros en Excel o CSV.",
                                ]}
                            />
                        </Stage>
                    </Section>

                    <Section id="instituciones" icon={Building2} eyebrow="Si eres una institución" where="Correo y web" title="Hospeda los puntos y recibe un certificado cada mes.">
                        <P>Para universidades, conjuntos residenciales, empresas y espacios públicos que quieren contenedores de Zyrcle en sus sedes.</P>

                        <Stage label="Qué necesitas">
                            <P>
                                Solo un correo y un navegador: no hay app que instalar. Para recibir su parte por transferencia, la cuenta bancaria de la institución.
                            </P>
                        </Stage>

                        <Stage label="Paso 1" title="Pídelo en la web">
                            <P>
                                Llena el formulario: el nombre de la institución, de qué tipo es, quién es el contacto, qué sedes tiene y dónde, y cómo quiere recibir su 10 %. Te llega un
                                correo de confirmación.
                            </P>
                            <Actions>
                                <Action to="/solicitud/institucion" primary icon={Send}>
                                    Pedir Zyrcle para mi institución
                                </Action>
                                {CONTACT_WHATSAPP ? (
                                    <Action href={`https://wa.me/${CONTACT_WHATSAPP}`} icon={MessageCircle}>
                                        Hablemos por WhatsApp
                                    </Action>
                                ) : null}
                            </Actions>
                        </Stage>

                        <Stage label="Después" title="El equipo te contacta">
                            <P>
                                El equipo de Zyrcle acuerda contigo dónde van los contenedores. Al aprobar la solicitud, te llega un correo de bienvenida al correo que dejaste, y desde ahí:
                            </P>
                            <Steps
                                items={[
                                    "Cada mes llega por correo el certificado de impacto, con el PDF adjunto: los kilos vendidos a un reciclador, por material, y el CO₂e evitado. Un mes sin ventas no trae certificado.",
                                    "Cualquiera puede verificar ese certificado en la web, sin pedirnos nada: el navegador lo compara con lo que quedó escrito en la cadena.",
                                    "La institución recibe el 10 % de cada venta del material de sus sedes. Zyrcle se lo transfiere cada mes a su cuenta bancaria y le avisa por correo con el monto y la referencia. Si la institución tiene una tienda en el campus que cobra con Zyrcle, puede recibirlo en la cuenta de esa tienda.",
                                    "El equipo de Zyrcle le pasa los datos del año en Excel, listos para UI GreenMetric, y puede fijar una meta mensual por sede.",
                                ]}
                            />
                            <Actions>
                                <Action to="/sites">Ver las sedes y sus certificados</Action>
                            </Actions>
                        </Stage>
                    </Section>

                    <Section id="centros" icon={Scale} eyebrow="Si eres un centro de acopio" where="Portal web" title="Registra cada compra desde el celular.">
                        <P>Para centros de acopio que compran el material de Zyrcle: bolsas ya separadas por material y pesadas en el contenedor.</P>

                        <Stage label="Qué necesitas">
                            <P>Solo un correo y un navegador, en el celular o en el computador: no hay app que instalar.</P>
                        </Stage>

                        <Stage label="Paso 1" title="Pídelo en la web">
                            <P>Llena el formulario con el nombre del centro, su NIT, la dirección y quién es el contacto. Te llega un correo de confirmación.</P>
                            <Actions>
                                <Action to="/solicitud/centro" primary icon={Send}>
                                    Pedir acceso para mi centro
                                </Action>
                            </Actions>
                        </Stage>

                        <Stage label="Después" title="Zyrcle crea tu cuenta del portal">
                            <P>
                                El equipo revisa la solicitud y acuerda contigo los precios por material. Al aprobarla, Zyrcle crea tu cuenta del portal con el correo que dejaste, y te llega
                                un correo con el enlace. Desde ahí:
                            </P>
                            <Steps
                                items={[
                                    "Entra al portal con tu correo. No hay contraseña: te mandamos un código de 6 dígitos.",
                                    "Cuando compres bolsas de Zyrcle, registra la compra: el peso de tu báscula, lo que pagaste y una foto del tiquete.",
                                    "Zyrcle la revisa contra sus propios pesos y te muestra si la aceptó.",
                                ]}
                            />
                            <Actions>
                                <Action to="/center">Abrir el portal</Action>
                            </Actions>
                        </Stage>
                    </Section>

                    <Section id="operadores" icon={LayoutDashboard} eyebrow="Si eres del equipo" where="Consola" title="Todo lo que pasa, en un solo lugar.">
                        <P>
                            En la consola se aprueban las solicitudes, se revisan los depósitos dudosos, se registran recolecciones y ventas, se paga a tiendas e instituciones y se ve si el
                            sistema está sano.
                        </P>

                        <Stage label="Qué necesitas">
                            <P>Un correo que un administrador haya agregado en la consola, y un navegador. Al agregarte, te llega un correo.</P>
                        </Stage>

                        <Stage label="Paso 1" title="Entra con tu correo">
                            <P>Te mandamos un código de 6 dígitos. No hay contraseña.</P>
                        </Stage>

                        <Stage label="Después">
                            <Steps
                                items={[
                                    "Las solicitudes de recolectores, tiendas, instituciones y centros llegan a la pestaña Solicitudes. Al aprobar una, la persona recibe su bienvenida. Al rechazarla, escribe la razón: le llega a la persona.",
                                    "Cuando das una parte, la consola te dice si le llegó el aviso por correo o en la app. Si no, díselo tú.",
                                    "Ver el número completo de una cuenta bancaria queda registrado con tu correo y la hora.",
                                    "Los cambios de administración de la cadena los firman 2 de 3 personas en la página de multifirma.",
                                ]}
                            />
                        </Stage>

                        <Actions>
                            <Action to="/console" primary>
                                Abrir la consola
                            </Action>
                            <Action to="/multisig">Multifirma</Action>
                        </Actions>
                    </Section>

                    <Section id="verificar" icon={BadgeCheck} eyebrow="Para cualquiera" where="Web" title="Verifica un certificado sin pedirle permiso a nadie.">
                        <P>
                            Cada certificado tiene su propia página, a la que lleva el código QR del PDF. Al abrirla, tu navegador recalcula la huella de cada depósito y la compara con la que
                            quedó escrita en ZyrcleChain. Si alguien cambiara un número, no cuadraría.
                        </P>
                        <Actions>
                            <Action to="/sites">Ver los certificados</Action>
                        </Actions>
                    </Section>

                    <Section id="correos" icon={Mail} eyebrow="Para cualquiera" where="Correo" title="Los correos que te puede mandar Zyrcle.">
                        <Steps
                            items={[
                                "Un código de 6 dígitos cuando pides entrar. Vence en 10 minutos.",
                                "Una confirmación cuando envías una solicitud desde la web, como institución o centro de acopio.",
                                "Una bienvenida cuando creas tu cuenta, cuando el equipo aprueba tu solicitud o cuando te da una parte: recolector, tienda, institución, centro de acopio o equipo. Trae el enlace a tu parte.",
                                "Una respuesta si tu solicitud no se aprueba, con la razón. Puedes enviar otra cuando quieras.",
                                "Avisos cuando tu cuenta pasa a otro teléfono, para que puedas cancelarlo si no fuiste tú.",
                                "El certificado mensual, si tu institución lo recibe.",
                                "El aviso de cada transferencia a tu institución, con el monto y la referencia del banco.",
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
