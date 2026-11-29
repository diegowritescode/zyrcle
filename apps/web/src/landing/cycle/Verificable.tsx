// Verificable: the certificate writes itself as the visitor scrolls, and the ring closes into a seal
// that stamps it. Only what was sold counts, each deposit is claimed once, and the fingerprint
// resolves out of noise into the one that gets anchored. The fingerprint shown is an example.
import { motion, useMotionValueEvent, useTransform, type MotionValue } from "framer-motion";
import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import { Z_DOT, Z_PATH, Z_STROKE } from "@/lib/brand";
import { Count, Scene, Steps, Title, type Step } from "./kit";
import { useBox, useNarrow, useScene, useSeg, useStep } from "./hooks";

const KG = 8;
const PET_G = 1168; // EPA WARM v16, grams of CO2e avoided per kilogram of PET recycled (ADR 0027)
const HASH = "7f3a9c0e5b21d84f6ca07e93b1d25f48e0c6a3b97d14f2058a6e9c3b70d1f2a4";

const STEPS: Step[] = [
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
        Cada depósito se reclama una sola vez, así que ningún kilo aparece en dos certificados. El CO₂e evitado sale de los factores de
        EPA WARM v16.
      </p>
    ),
  },
  {
    title: "Su huella queda en la cadena",
    tag: "IPFS + cadena de Zyrcle",
    body: (
      <p>
        El certificado se publica con una copia permanente en IPFS y su huella queda anclada en la cadena. Cualquiera lo comprueba desde
        el navegador.
      </p>
    ),
  },
];

const CUTS = [0.3, 0.58];
const BLOCK_AT = [0.04, 0.32, 0.6];

export function Verificable() {
  return (
    <Scene id="verificable" length={3.8} tone="sage" label="Cómo se verifica un certificado">
      <Stage />
    </Scene>
  );
}

function Stage() {
  const { progress: p, reduced } = useScene();
  const [ref, { w, h }] = useBox<HTMLDivElement>();
  const narrow = useNarrow(w);
  const step = useStep(p, CUTS);
  return (
    <div className="rs-stage" ref={ref}>
      <div className="rs-copy">
        <p className="eyebrow">Verificable</p>
        <Title text="Verificable, *no prometido.*" />
        <p className="rs-lede">Un certificado de Zyrcle se puede comprobar sin pedirnos permiso. Así se arma.</p>
        <Steps steps={STEPS} step={reduced ? 2 : step} />
      </div>
      {w ? (
        <div className="cert-wrap">
          <article className="cert" aria-hidden="true">
            <ClosingRing p={p} r={narrow ? Math.min(w * 0.62, h * 0.3) : Math.min(h * 0.4, 360)} />
            <header className="cert-head">
              <span className="cert-kicker">Certificado de impacto</span>
              <span className="cert-ex">ejemplo</span>
            </header>
            <Block i={0} p={p} narrow={narrow} step={step}>
              <Sold p={p} />
            </Block>
            <Block i={1} p={p} narrow={narrow} step={step}>
              <Claims p={p} />
            </Block>
            <Block i={2} p={p} narrow={narrow} step={step}>
              <Fingerprint p={p} narrow={narrow} />
            </Block>
            <Seal p={p} />
          </article>
        </div>
      ) : null}
    </div>
  );
}

function Block({ i, p, narrow, step, children }: { i: number; p: MotionValue<number>; narrow: boolean; step: number; children: ReactNode }) {
  const t = useSeg(p, BLOCK_AT[i], BLOCK_AT[i] + 0.07);
  const y = useTransform(t, [0, 1], [14, 0]);
  const opacity = useTransform(t, [0, 1], [0.08, 1]);
  // On a phone only the current block fits; on a wide screen the certificate fills in.
  if (narrow && i !== step) return null;
  return (
    <motion.section className="cert-block" style={{ opacity, y }}>
      {children}
    </motion.section>
  );
}

function Sold({ p }: { p: MotionValue<number> }) {
  const strike = useSeg(p, 0.14, 0.22);
  const faded = useTransform(strike, [0, 1], [1, 0.5]);
  return (
    <ul className="cert-rows">
      <li className="ok">
        <span className="cert-mark">✓</span>
        <span>
          <b className="num">{KG} kg de PET</b> vendidos al centro de acopio
        </span>
      </li>
      <motion.li className="no" style={{ opacity: faded }}>
        <span className="cert-mark">✕</span>
        <span className="cert-strike">
          Lo que sigue en el contenedor
          <motion.i style={{ scaleX: strike }} />
        </span>
        <em>todavía no cuenta</em>
      </motion.li>
    </ul>
  );
}

const SEEDS = 12;

function Claims({ p }: { p: MotionValue<number> }) {
  const co2 = useTransform(useSeg(p, 0.48, 0.56), (v) => (v * KG * PET_G) / 1000);
  return (
    <div>
      <div className="cert-seeds">
        {Array.from({ length: SEEDS }, (_, i) => (
          <Seed key={i} p={p} at={0.35 + (i / SEEDS) * 0.1} />
        ))}
        <Twice p={p} />
      </div>
      <p className="cert-co2">
        {KG} kg × {PET_G.toLocaleString("es-CO")} g ={" "}
        <b>
          <Count value={co2} format={(n) => n.toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} className="num" /> kg de CO₂e
        </b>{" "}
        evitado
      </p>
    </div>
  );
}

function Seed({ p, at }: { p: MotionValue<number>; at: number }) {
  const t = useSeg(p, at, at + 0.02);
  return <motion.span className="cert-seed" style={{ "--on": t } as unknown as CSSProperties} />;
}

function Twice({ p }: { p: MotionValue<number> }) {
  const t = useSeg(p, 0.46, 0.5);
  const x = useTransform(t, [0, 0.6, 0.75, 0.9, 1], [24, 0, -5, 4, 0]);
  return (
    <motion.span className="cert-twice" style={{ opacity: t, x }}>
      <span className="cert-seed dup" />
      ya reclamado
    </motion.span>
  );
}

const HEX = "0123456789abcdef";

function Fingerprint({ p, narrow }: { p: MotionValue<number>; narrow: boolean }) {
  const code = useRef<HTMLElement>(null);
  const resolve = useSeg(p, 0.62, 0.76);
  const draw = (v: number) => {
    const k = Math.floor(v * HASH.length);
    let s = HASH.slice(0, k);
    for (let i = k; i < HASH.length; i++) s += HEX[(Math.random() * 16) | 0];
    const size = narrow ? 16 : 32;
    const lines = [];
    for (let i = 0; i < s.length; i += size) lines.push(s.slice(i, i + size).replace(/(.{8})(?=.)/g, "$1 "));
    if (code.current) {
      code.current.textContent = lines.join("\n");
      code.current.classList.toggle("done", v >= 1);
    }
  };
  useMotionValueEvent(resolve, "change", draw);
  useEffect(() => draw(resolve.get()));
  const anchors = useSeg(p, 0.88, 0.95);
  const y = useTransform(anchors, [0, 1], [8, 0]);
  return (
    <div className="cert-hash">
      <span className="cert-hash-l">Huella SHA-256 · ejemplo</span>
      <code ref={code} className="num" />
      <motion.div className="cert-anchors" style={{ opacity: anchors, y }}>
        <span>
          <i /> IPFS · copia permanente
        </span>
        <span>
          <i /> Cadena de Zyrcle · huella anclada
        </span>
      </motion.div>
    </div>
  );
}

/** A big ring around the certificate that closes as it fills in, then gives way to the seal. */
function ClosingRing({ p, r }: { p: MotionValue<number>; r: number }) {
  const len = useSeg(p, 0.02, 0.78);
  const opacity = useTransform(p, [0.78, 0.84], [1, 0], { clamp: true });
  const scale = useTransform(p, [0.78, 0.84], [1, 0.3], { clamp: true });
  const s = r * 2 + 8;
  return (
    <motion.div className="cert-ring" style={{ opacity, scale }}>
      <svg width={s} height={s} viewBox={`${-r - 4} ${-r - 4} ${s} ${s}`} style={{ left: -s / 2, top: -s / 2 }}>
        <circle r={r} className="cert-ring-track" />
        <motion.circle r={r} className="cert-ring-line" transform="rotate(-90)" style={{ pathLength: len }} strokeLinecap="round" />
      </svg>
    </motion.div>
  );
}

/** The ring of the mark, closed into a seal, stamped on the certificate. */
function Seal({ p }: { p: MotionValue<number> }) {
  const id = `s${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const t = useSeg(p, 0.78, 0.86);
  const scale = useTransform(t, [0, 0.8, 1], [2.4, 0.94, 1]);
  const rotate = useTransform(t, [0, 1], [-70, -14]);
  const opacity = useTransform(t, [0, 0.3, 1], [0, 1, 1]);
  const ripple = useSeg(p, 0.84, 0.94);
  const rippleScale = useTransform(ripple, [0, 1], [1, 1.7]);
  const rippleOpacity = useTransform(ripple, [0, 0.2, 1], [0, 0.7, 0]);
  return (
    <div className="cert-seal">
      <motion.span className="cert-ripple" style={{ scale: rippleScale, opacity: rippleOpacity }} />
      <motion.svg viewBox="0 0 120 120" style={{ scale, rotate, opacity }}>
        <defs>
          <path id={id} d="M60 60m-45 0a45 45 0 1 1 90 0a45 45 0 1 1 -90 0" />
        </defs>
        <circle cx="60" cy="60" r="56" className="seal-ring" />
        <circle cx="60" cy="60" r="34" className="seal-inner" />
        <text className="seal-text">
          <textPath href={`#${id}`}>ZYRCLE · VERIFICABLE · SIN DOBLE CONTEO ·</textPath>
        </text>
        <g transform="translate(40 40) scale(0.625)">
          <path d={Z_PATH} fill="none" strokeWidth={Z_STROKE} strokeLinecap="round" strokeLinejoin="round" className="seal-z" />
          <circle cx={Z_DOT.x} cy={Z_DOT.y} r={Z_DOT.r} className="seal-dot" />
        </g>
      </motion.svg>
    </div>
  );
}

// EPA WARM v16, recycling against landfill, grams of CO2e avoided per kilogram (ADR 0027).
const CO2 = [
  { m: "Latas de aluminio", g: 10086 },
  { m: "Papel", g: 3990 },
  { m: "Cartón", g: 3660 },
  { m: "PET", g: 1168 },
  { m: "HDPE", g: 860 },
  { m: "Vidrio", g: 331 },
];

/** The CO2e factors, each bar as long as its factor. */
export function Co2Bars() {
  const max = CO2[0].g;
  return (
    <section className="rs-band tone-sage" data-tone="sage" aria-labelledby="co2-t">
      <div className="wrap">
        <figure className="co2">
          <figcaption>
            <b id="co2-t">CO₂e evitado por cada kilo reciclado</b>
            <span>gramos, EPA WARM v16, reciclaje frente a relleno sanitario</span>
          </figcaption>
          <ol>
            {CO2.map((c, i) => (
              <li key={c.m}>
                <span className="co2-m">{c.m}</span>
                <span className="co2-track">
                  <motion.span
                    className="co2-bar"
                    initial={{ width: "0%" }}
                    whileInView={{ width: `${Math.max(3, (c.g / max) * 100)}%` }}
                    viewport={{ once: true, amount: 0.8 }}
                    transition={{ duration: 1.1, delay: i * 0.09, ease: [0.22, 1, 0.36, 1] }}
                  />
                </span>
                <span className="co2-v num">{c.g.toLocaleString("es-CO")} g</span>
              </li>
            ))}
          </ol>
          <p className="co2-note">Un kilo de latas evita casi 9 veces más CO₂e que un kilo de PET. Es una cifra indicativa, no un bono de carbono.</p>
        </figure>
      </div>
    </section>
  );
}
