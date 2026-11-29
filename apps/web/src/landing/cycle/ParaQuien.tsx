// Para quién: the people in the cycle sit on the ring, and the ring turns as the visitor scrolls,
// bringing each one to the top in turn. It never stops while the page moves: the turn follows the
// scroll, and only the text changes in steps.
import { motion, useTransform, type MotionValue } from "framer-motion";
import { useMemo, type CSSProperties } from "react";
import { Z_DOT, Z_PATH, Z_STROKE } from "@/lib/brand";
import { arc, polar } from "./geom";
import { Scene, Steps, Title, type Step } from "./kit";
import { useBox, useNarrow, useScene, useStep } from "./hooks";

const ACTORS = [
  {
    glyph: "10 %",
    name: "Universidades y conjuntos",
    short: "Campus",
    tag: "10 % de cada venta",
    body: "Hospedan el punto y reciben un certificado mensual con los kilos por material y el CO₂e evitado, con datos listos para UI GreenMetric y metas por sede.",
  },
  {
    glyph: "15 %",
    name: "Recolectores",
    short: "Recolector",
    tag: "15 % de cada venta",
    body: "Recogen bolsas que el propio contenedor ya pesó y etiquetó, con aviso cuando un punto se está llenando.",
  },
  {
    glyph: "kg",
    name: "Centros de acopio",
    short: "Centro de acopio",
    tag: "Material separado por tipo",
    body: "Registran cada compra desde el celular: el peso de su báscula, lo que pagaron y una foto del tiquete. Sin planillas aparte.",
  },
  {
    glyph: "QR",
    name: "Comercios del campus",
    short: "Comercio",
    tag: "Cobros con QR",
    body: "Reciben pagos con un código QR desde la app y cambian lo recibido a pesos. Así la plata del reciclaje se queda en el campus.",
  },
];

const STEPS: Step[] = ACTORS.map((a) => ({ title: a.name, tag: a.tag, body: <p>{a.body}</p> }));
const CUTS = [0.25, 0.5, 0.75];

function layout(w: number, h: number, narrow: boolean) {
  const cw = Math.min(w, 1240);
  const off = (w - cw) / 2;
  const R = narrow ? Math.min(w * 0.3, h * 0.14) : Math.min(h * 0.27, cw * 0.2);
  return { cx: narrow ? w / 2 : off + cw * 0.72, cy: narrow ? h * 0.45 : h * 0.54, R };
}

export function ParaQuien() {
  return (
    <Scene id="para-quien" length={4.2} tone="sage" label="Para quién es Zyrcle">
      <Stage />
    </Scene>
  );
}

function Stage() {
  const { progress: p, reduced } = useScene();
  const [ref, { w, h }] = useBox<HTMLDivElement>();
  const narrow = useNarrow(w);
  const step = useStep(p, CUTS);
  const g = useMemo(() => (w ? layout(w, h, narrow) : null), [w, h, narrow]);
  // Actor k is at the top when the ring has turned k quarters; the turn follows the scroll.
  const turn = useTransform(p, [0.125, 0.875], [0, -270], { clamp: true });
  const markScale = g ? (g.R * 0.62) / 64 : 1;
  return (
    <div className="rs-stage" ref={ref}>
      <div className="rs-copy">
        <p className="eyebrow">Para quién</p>
        <Title text="Un círculo donde *todos ganan algo.*" />
        <p className="rs-lede">El material da la vuelta por el campus, y la plata también. Cada quien que lo mueve recibe su parte.</p>
        <Steps steps={STEPS} step={reduced ? 3 : step} />
      </div>
      {g ? (
        <>
          <svg className="rs-art" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
            <circle cx={g.cx} cy={g.cy} r={g.R} className="cycle-track" />
            <motion.g style={{ rotate: turn, originX: "50%", originY: "50%" }} className="cycle-spin">
              {[0, 1, 2, 3].map((k) => (
                <path key={k} d={arc(g.cx, g.cy, g.R, k * 90 + 18, k * 90 + 72)} className="cycle-flow" />
              ))}
              {[0, 1, 2, 3].map((k) => {
                const [x, y] = polar(g.cx, g.cy, g.R, k * 90 + 45);
                return <path key={`c${k}`} d={chevron(x, y, k * 90 + 45, g.R * 0.05)} className="cycle-chev" />;
              })}
            </motion.g>
            <g className="cycle-comet-wrap" style={{ transformOrigin: `${g.cx}px ${g.cy}px` }}>
              <path d={arc(g.cx, g.cy, g.R, -16, 0)} className="cycle-comet" />
            </g>
            <g transform={`translate(${g.cx - 32 * markScale} ${g.cy - 32 * markScale}) scale(${markScale})`} className="cycle-mark">
              <path d={Z_PATH} fill="none" strokeWidth={Z_STROKE} strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={Z_DOT.x} cy={Z_DOT.y} r={Z_DOT.r} />
            </g>
          </svg>
          {ACTORS.map((a, k) => (
            <Node key={k} k={k} a={a} g={g} turn={turn} narrow={narrow} />
          ))}
        </>
      ) : null}
    </div>
  );
}

/** A small arrowhead on the ring at angle `a`, pointing along the turn. */
function chevron(x: number, y: number, a: number, s: number) {
  // Clockwise along the ring, in this file's angles (0 at the top), is (cos a, sin a).
  const t = (a * Math.PI) / 180;
  const dx = Math.cos(t);
  const dy = Math.sin(t);
  const nx = -dy;
  const ny = dx;
  return `M${x - dx * s + nx * s} ${y - dy * s + ny * s}L${x + dx * s * 0.6} ${y + dy * s * 0.6}L${x - dx * s - nx * s} ${y - dy * s - ny * s}`;
}

function Node({ k, a, g, turn, narrow }: { k: number; a: (typeof ACTORS)[number]; g: ReturnType<typeof layout>; turn: MotionValue<number>; narrow: boolean }) {
  const x = useTransform(turn, (t) => polar(g.cx, g.cy, g.R, k * 90 + t)[0]);
  const y = useTransform(turn, (t) => polar(g.cx, g.cy, g.R, k * 90 + t)[1]);
  // 1 at the top of the ring, 0 a quarter turn away or more.
  const on = useTransform(turn, (t) => {
    const m = (((k * 90 + t) % 360) + 360) % 360;
    return Math.max(0, 1 - Math.min(m, 360 - m) / 90);
  });
  const scale = useTransform(on, [0, 1], [narrow ? 0.82 : 0.86, narrow ? 1.12 : 1.18]);
  const nameOpacity = useTransform(on, [0, 1], [narrow ? 0 : 0.55, 1]);
  return (
    <motion.div className="cycle-node" style={{ x, y, "--on": on } as unknown as CSSProperties}>
      <div className="anchor">
        <motion.div className="cycle-node-in" style={{ scale }}>
          <span className="cycle-bubble">{a.glyph}</span>
          <motion.span className="cycle-name" style={{ opacity: nameOpacity }}>
            {narrow ? a.short : a.name}
          </motion.span>
        </motion.div>
      </div>
    </motion.div>
  );
}
