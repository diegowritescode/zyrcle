// The sections after the 3D story, each told with a 2D illustration that changes as you scroll.
// Every figure comes from Zyrcle's code and decision records; examples are labelled as examples.
import { useRef, type CSSProperties } from "react";
import { CertArt, CircleArt, SplitArt } from "./art";
import { LIME, Z_DOT, Z_PATH, Z_STROKE } from "@/lib/brand";
import { useSpan } from "./scroll";
import { Scrolly } from "./Scrolly";
import { Reveal, Words } from "./Words";

import { CONTACT_WHATSAPP, REPO_URL as REPO } from "@/lib/config";

const DEMO = "/recycling";
const WHATSAPP_TEXT = "Hola, vi la página de Zyrcle y me interesa hablar de un piloto en mi campus.";

// EPA WARM v16, recycling against landfill, grams of CO2e avoided per kilogram (ADR 0027).
const CO2 = [
  { m: "Latas de aluminio", g: 10086 },
  { m: "Papel", g: 3990 },
  { m: "Cartón", g: 3660 },
  { m: "PET", g: 1168 },
  { m: "HDPE", g: 860 },
  { m: "Vidrio", g: 331 },
];

const fmt = (n: number) => n.toLocaleString("es-CO");

export function Split() {
  return (
    <Scrolly
      id="reparto"
      eyebrow="Reparto"
      title="Cada peso de la venta *tiene dueño.*"
      lede={
        <p>
          Sigue una bolsa desde el punto hasta tu bolsillo. Los porcentajes están escritos en el contrato de la Tesorería
          de Zyrcle, y nadie los cambia a mano.
        </p>
      }
      Art={SplitArt}
      steps={[
        {
          title: "Una bolsa sale del punto",
          tag: "8 kg de PET · ejemplo",
          body: <p>El recolector se lleva la bolsa. El contenedor ya la pesó, y cada gramo sigue atado a la persona que lo depositó.</p>,
        },
        {
          title: "El centro de acopio la compra",
          tag: "$1.000 el kilo · $8.000",
          body: <p>Registra la compra desde el celular, con el peso de su propia báscula y una foto del tiquete.</p>,
        },
        {
          title: "El contrato reparte la venta",
          tag: "65 · 15 · 10 · 10",
          body: (
            <p>
              El 65 % es para quienes reciclaron, el 15 % para el recolector, el 10 % para la institución que hospeda el
              punto y el 10 % para la operación.
            </p>
          ),
        },
        {
          title: "Y a ti te llega el resto",
          tag: "$16 − $12 = $4",
          body: (
            <p>
              Tu parte se calcula por gramos. Con 25 g de 8.000 te tocan $16, ya recibiste $12 de anticipo y te llegan $4.
              Si la venta sale por debajo de lo estimado, una reserva cubre la diferencia: a nadie se le cobra de vuelta.
            </p>
          ),
        },
      ]}
    />
  );
}

export function Audiences() {
  return (
    <Scrolly
      id="para-quien"
      alt
      eyebrow="Para quién"
      title="Un círculo donde *todos ganan algo.*"
      lede={<p>El material da la vuelta por el campus, y la plata también. Cada quien que lo mueve recibe su parte.</p>}
      Art={CircleArt}
      steps={[
        {
          title: "Universidades y conjuntos",
          tag: "10 % de cada venta",
          body: (
            <p>
              Hospedan el punto y reciben un certificado mensual con los kilos por material y el CO₂e evitado, con datos listos
              para UI GreenMetric y metas por sede.
            </p>
          ),
        },
        {
          title: "Recolectores",
          tag: "15 % de cada venta",
          body: <p>Recogen bolsas que el propio contenedor ya pesó y etiquetó, con aviso cuando un punto se está llenando.</p>,
        },
        {
          title: "Centros de acopio",
          tag: "Material separado por tipo",
          body: <p>Registran cada compra desde el celular: el peso de su báscula, lo que pagaron y una foto del tiquete. Sin planillas aparte.</p>,
        },
        {
          title: "Comercios del campus",
          tag: "Cobros con QR",
          body: <p>Reciben pagos con un código QR desde la app y cambian lo recibido a pesos. Así la plata del reciclaje se queda en el campus.</p>,
        },
      ]}
    />
  );
}

function Co2Chart() {
  const max = CO2[0].g;
  return (
    <div className="wrap">
      <Reveal className="chart-wrap" span={0.5}>
        <figure className="chart">
          <figcaption>
            <b>CO₂e evitado por cada kilo reciclado</b>
            <span>gramos, EPA WARM v16, reciclaje frente a relleno sanitario</span>
          </figcaption>
          <ol className="bars">
            {CO2.map((c, i) => (
              <li key={c.m}>
                <span className="bar-label">{c.m}</span>
                <span className="bar-track">
                  <span className="bar" style={{ "--w": `${Math.max(2.5, (c.g / max) * 100)}%`, "--d": i * 0.09 } as CSSProperties} />
                </span>
                <span className="bar-value num">{fmt(c.g)} g</span>
              </li>
            ))}
          </ol>
          <p className="chart-note">Un kilo de latas evita casi 9 veces más CO₂e que un kilo de PET. Es una cifra indicativa, no un bono de carbono.</p>
        </figure>
      </Reveal>
    </div>
  );
}

export function Proof() {
  return (
    <Scrolly
      id="verificable"
      eyebrow="Verificable"
      title="Verificable, *no prometido.*"
      lede={<p>Un certificado de Zyrcle se puede comprobar sin pedirnos permiso. Así se arma.</p>}
      Art={CertArt}
      steps={[
        {
          title: "Solo cuenta lo que se vendió",
          tag: "Material vendido de verdad",
          body: <p>Un kilo entra al certificado cuando el centro de acopio lo compra, no cuando cae en el contenedor.</p>,
        },
        {
          title: "Un gramo, un reclamo",
          tag: "Sin doble conteo",
          body: (
            <p>
              Cada depósito se reclama una sola vez, así que ningún kilo aparece en dos certificados. El CO₂e evitado sale de los
              factores de EPA WARM v16.
            </p>
          ),
        },
        {
          title: "Su huella queda en la cadena",
          tag: "IPFS + cadena de Zyrcle",
          body: (
            <p>
              El certificado se publica con una copia permanente en IPFS y su huella queda anclada en la cadena. Cualquiera lo
              comprueba desde el navegador.
            </p>
          ),
        },
      ]}
      after={<Co2Chart />}
    />
  );
}

const STEPS = [
  { when: "Mayo 2025", what: "Primer lugar en una hackathon", text: "La primera versión se construyó en un solo día." },
  {
    when: "Noviembre 2026",
    what: "Reconstruido desde cero",
    text: "App Android, panel web, consola de operación, portal para centros de acopio y una Tesorería en la cadena propia de Zyrcle, sobre Avalanche (red de pruebas).",
  },
  {
    when: "Hoy",
    what: "Funciona de punta a punta, con contenedores simulados",
    text: "El simulador habla el mismo protocolo que usará el hardware. Todavía no hay usuarios reales.",
  },
  { when: "Siguiente", what: "Un campus piloto", text: "Un punto de pesaje atendido por una persona, en una sede, durante unas semanas." },
];

export function Status() {
  const line = useRef<HTMLOListElement>(null);
  useSpan(line, (p) => {
    line.current?.querySelectorAll("li").forEach((li, i) => {
      li.classList.toggle("passed", p >= (i / (STEPS.length - 1)) * 0.92);
    });
  });
  return (
    <section className="band alt" id="estado">
      <div className="wrap two">
        <Reveal className="lede">
          <p className="eyebrow">Estado</p>
          <Words text="Dónde estamos, *sin adornos.*" />
          <div className="lede-text">
            <p>
              El software está completo y en línea. Lo que falta es lo más importante: probarlo con personas reales en un campus.
              El código y cada decisión del proyecto están publicados.
            </p>
            <a className="link" href={REPO} target="_blank" rel="noopener">
              Ver el código y las decisiones en GitHub
            </a>
          </div>
        </Reveal>
        <ol className="timeline" ref={line}>
          {STEPS.map((s, i) => (
            <li key={s.when} className={i === STEPS.length - 1 ? "next" : undefined}>
              <span className="when">{s.when}</span>
              <b>{s.what}</b>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Pilot() {
  const ref = useRef<HTMLElement>(null);
  useSpan(ref);
  return (
    <section className="band pilot" id="piloto" ref={ref}>
      <div className="wrap">
        <Reveal>
          <p className="eyebrow">Piloto</p>
          <Words text="Lleva Zyrcle *a tu campus.*" />
          <p className="pilot-text">
            Buscamos la primera universidad para un piloto pequeño y medible. Zyrcle pone el software y el reporte; el punto, el
            centro de acopio y las reglas los definimos juntos.
          </p>
          <div className="actions">
            {CONTACT_WHATSAPP ? (
              <a
                className="btn primary"
                href={`https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent(WHATSAPP_TEXT)}`}
                target="_blank"
                rel="noopener"
              >
                Escríbenos por WhatsApp
              </a>
            ) : null}
            <a className={CONTACT_WHATSAPP ? "btn ghost" : "btn primary"} href={DEMO}>
              Probar la demo en vivo
            </a>
            <a className="btn ghost" href={REPO} target="_blank" rel="noopener">
              Ver el código
            </a>
          </div>
        </Reveal>
      </div>
      <svg className="pilot-ring" viewBox="0 0 64 64" aria-hidden="true">
        <path d={Z_PATH} fill="none" strokeWidth={Z_STROKE} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={Z_DOT.x} cy={Z_DOT.y} r={Z_DOT.r} />
      </svg>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap foot-row">
        <span className="brand-sm">
          <Logo /> zyrcle
        </span>
        <span>Medellín, Colombia · 2026</span>
        <span className="foot-note">La demo corre en una red de pruebas: sus saldos no tienen valor real todavía.</span>
      </div>
    </footer>
  );
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 64 64" aria-hidden="true">
      <path d={Z_PATH} fill="none" stroke="currentColor" strokeWidth={Z_STROKE} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={Z_DOT.x} cy={Z_DOT.y} r={Z_DOT.r} fill={LIME} />
    </svg>
  );
}
