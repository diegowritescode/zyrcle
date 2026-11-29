// Estado: the ring as the project's timeline. It fills as far as today and stops there; the last
// stretch, to a pilot campus, is dotted, because the cycle has not closed yet.
import { AnimatePresence, motion, useTransform, type MotionValue } from "framer-motion";
import { useMemo } from "react";
import { REPO_URL as REPO } from "@/lib/config";
import { arc, polar } from "./geom";
import { Grow, Scene, Steps, Title, type Step } from "./kit";
import { useBox, useNarrow, useScene, useSeg, useStep } from "./hooks";

const MILESTONES = [
  { when: "Mayo 2025", what: "Primer lugar en una hackathon", text: "La primera versión se construyó en un solo día.", at: 0 },
  {
    when: "Noviembre 2026",
    what: "Reconstruido desde cero",
    text: "App Android, panel web, consola de operación, portal para centros de acopio y una Tesorería en la cadena propia de Zyrcle, sobre Avalanche (red de pruebas).",
    at: 110,
  },
  {
    when: "Hoy",
    what: "Funciona de punta a punta, con contenedores simulados",
    text: "El simulador habla el mismo protocolo que usará el hardware. Todavía no hay usuarios reales.",
    at: 250,
  },
  { when: "Siguiente", what: "Un campus piloto", text: "Un punto de pesaje atendido por una persona, en una sede, durante unas semanas.", at: 330 },
];

const TODAY = MILESTONES[2].at;
const FILL_A = 0.04;
const FILL_B = 0.68;
const CUTS = [0.22, 0.47, 0.74];

const STEPS: Step[] = MILESTONES.map((m, i) => ({
  title: m.what,
  tag: m.when,
  body:
    i === MILESTONES.length - 1 ? (
      <>
        <p>{m.text}</p>
        <a className="link" href={REPO} target="_blank" rel="noopener">
          Ver el código y las decisiones en GitHub
        </a>
      </>
    ) : (
      <p>{m.text}</p>
    ),
}));

function layout(w: number, h: number, narrow: boolean) {
  const cw = Math.min(w, 1240);
  const off = (w - cw) / 2;
  const R = narrow ? Math.min(w * 0.27, h * 0.13) : Math.min(h * 0.26, cw * 0.19);
  return { cx: narrow ? w / 2 : off + cw * 0.72, cy: narrow ? h * 0.45 : h * 0.54, R, W: Math.max(8, R * 0.08) };
}

export function Estado() {
  return (
    <Scene id="estado" length={3} tone="sage" label="Dónde está el proyecto">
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
  return (
    <div className="rs-stage" ref={ref}>
      <div className="rs-copy">
        <p className="eyebrow">Estado</p>
        <Title text="Dónde estamos, *sin adornos.*" />
        <p className="rs-lede">
          El software está completo y en línea. Lo que falta es lo más importante: probarlo con personas reales en un campus.
        </p>
        <Steps steps={STEPS} step={reduced ? 3 : step} />
      </div>
      {g ? (
        <>
          <svg className="rs-art" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
            <circle cx={g.cx} cy={g.cy} r={g.R} className="time-track" strokeWidth={g.W} />
            <Grow d={arc(g.cx, g.cy, g.R, 0, TODAY)} p={p} a={FILL_A} b={FILL_B} className="time-fill" width={g.W} />
            <Grow d={arc(g.cx, g.cy, g.R, TODAY + 6, 360 - 4)} p={p} a={0.74} b={0.8} className="time-next" width={g.W * 0.45} dash />
            {MILESTONES.map((m, i) => (
              <Marker key={i} i={i} g={g} p={p} at={m.at} />
            ))}
          </svg>
          <div className="time-center" style={{ left: g.cx, top: g.cy }}>
            <div className="anchor">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={step}
                  className={step === 3 ? "time-when next" : "time-when"}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28 }}
                >
                  {MILESTONES[reduced ? 2 : step].when}
                </motion.span>
              </AnimatePresence>
            </div>
          </div>
          {MILESTONES.map((m, i) => (
            <MarkerLabel key={i} i={i} g={g} p={p} narrow={narrow} />
          ))}
        </>
      ) : null}
    </div>
  );
}

type G = ReturnType<typeof layout>;
const reach = (at: number) => (at >= TODAY ? (at === TODAY ? FILL_B : 0.76) : FILL_A + (at / TODAY) * (FILL_B - FILL_A));

function Marker({ i, g, p, at }: { i: number; g: G; p: MotionValue<number>; at: number }) {
  const [x, y] = polar(g.cx, g.cy, g.R, at);
  const t = useSeg(p, reach(at) - 0.02, reach(at) + 0.02);
  const scale = useTransform(t, [0, 0.6, 1], [0.6, 1.25, 1]);
  const opacity = useTransform(t, [0, 1], [0.35, 1]);
  const next = i === MILESTONES.length - 1;
  return (
    <g>
      <motion.circle cx={x} cy={y} r={g.W * 1.05} className={next ? "time-dot next" : "time-dot"} style={{ scale, opacity }} />
      {next ? <circle cx={x} cy={y} r={g.W * 1.05} className="time-pulse" /> : null}
    </g>
  );
}

function MarkerLabel({ i, g, p, narrow }: { i: number; g: G; p: MotionValue<number>; narrow: boolean }) {
  const m = MILESTONES[i];
  const t = useSeg(p, reach(m.at) - 0.02, reach(m.at) + 0.03);
  const opacity = useTransform(t, [0, 1], [0.3, 1]);
  if (narrow) return null;
  const [x, y] = polar(g.cx, g.cy, g.R + g.W + 16, m.at);
  const side = m.at === 0 ? "top" : m.at < 180 ? "right" : "left";
  return (
    <motion.span className={`time-label ${side}`} style={{ left: x, top: y, opacity }}>
      <span className="anchor">{m.when}</span>
    </motion.span>
  );
}
