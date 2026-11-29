// Reparto: the sale of one bag as the ring of the mark. The ring draws itself around the sale, then
// splits into four arcs as long as each share of the contract (65, 15, 10, 10). The participants' arc
// breaks into one dot per deposit, and one of them is yours. Figures: the demo price of $1.000 per
// kilo (an example, and labelled as one), the split of the Treasury contract, and the advance of
// pricing.py (half the estimated value, rounded down).
import {
  AnimatePresence,
  motion,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { useMemo } from "react";
import { arc, pesos, polar } from "./geom";
import { Count, Grow, Scene, Steps, Title, type Step } from "./kit";
import { useBox, useNarrow, useScene, useSeg, useStep } from "./hooks";

const KG = 8;
const PRICE = 1000;
const SALE = KG * PRICE;
const MINE_G = 25;
const ADVANCE = Math.floor(0.5 * PRICE * (MINE_G / 1000));
const MINE = Math.floor((SALE * 0.65 * MINE_G) / (KG * 1000));

const SHARES = [
  { pct: 65, who: "quienes reciclaron", color: "#1e4d22" },
  { pct: 15, who: "el recolector", color: "#84cc16" },
  { pct: 10, who: "la institución", color: "#4c9a2a" },
  { pct: 10, who: "la operación", color: "#9fb39a" },
];

const STEPS: Step[] = [
  {
    title: "Una bolsa sale del punto",
    tag: `${KG} kg de PET · ejemplo`,
    body: (
      <p>
        El recolector se lleva la bolsa. El contenedor ya la pesó, y cada gramo
        sigue atado a la persona que lo depositó.
      </p>
    ),
  },
  {
    title: "El centro de acopio la compra",
    tag: `${pesos(PRICE)} el kilo · ${pesos(SALE)}`,
    body: (
      <p>
        Registra la compra desde el celular, con el peso de su propia báscula y
        una foto del tiquete.
      </p>
    ),
  },
  {
    title: "El contrato reparte la venta",
    tag: "65 · 15 · 10 · 10",
    body: (
      <p>
        Cada arco es tan largo como su parte. El reparto está escrito en el
        contrato de la Tesorería de Zyrcle, y nadie lo cambia a mano.
      </p>
    ),
  },
  {
    title: "Y a ti te llega el resto",
    tag: `${pesos(MINE)} − ${pesos(ADVANCE)} = ${pesos(MINE - ADVANCE)}`,
    body: (
      <p>
        Tu parte se calcula por gramos: con {MINE_G} g de{" "}
        {(KG * 1000).toLocaleString("es-CO")} te tocan {pesos(MINE)}. Ya
        recibiste {pesos(ADVANCE)} de anticipo, así que te llegan{" "}
        {pesos(MINE - ADVANCE)}. Si la venta sale por debajo de lo estimado, una
        reserva cubre la diferencia: a nadie se le cobra de vuelta.
      </p>
    ),
  },
];

const CUTS = [0.12, 0.25, 0.54];
const SPLIT_A = 0.26;
const SPLIT_B = 0.42;
const DOTS_A = 0.56;
const DOTS = 26;
const MINE_DOT = 17;

function layout(w: number, h: number, narrow: boolean) {
  const cw = Math.min(w, 1240);
  const off = (w - cw) / 2;
  const R = narrow
    ? Math.min(w * 0.25, h * 0.115)
    : Math.min(h * 0.26, cw * 0.19);
  const cx = narrow ? w / 2 : off + cw * 0.72;
  const cy = narrow ? h * 0.43 : h * 0.54;
  const W = Math.max(12, R * 0.17);
  let a = 0;
  const arcs = SHARES.map((s) => {
    const a0 = a;
    a += (s.pct / 100) * 360;
    return { ...s, a0, a1: a, mid: (a0 + a) / 2 };
  });
  return { cx, cy, R, W, arcs, push: R * 0.1 };
}

export function Reparto() {
  return (
    <Scene id="reparto" length={4.4} tone="sage" label="Reparto de una venta">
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
  const whole = useTransform(p, [SPLIT_A, SPLIT_A + 0.03], [1, 0], {
    clamp: true,
  });
  const split = useSeg(p, SPLIT_A, SPLIT_B);
  return (
    <div className="rs-stage" ref={ref}>
      <div className="rs-copy">
        <p className="eyebrow">Reparto</p>
        <Title text="Cada peso de la venta *tiene dueño.*" />
        <p className="rs-lede">
          Sigue una bolsa desde el punto hasta tu bolsillo.
        </p>
        <Steps steps={STEPS} step={reduced ? 3 : step} />
      </div>
      {g ? (
        <>
          <svg
            className="rs-art"
            width={w}
            height={h}
            viewBox={`0 0 ${w} ${h}`}
            aria-hidden="true"
          >
            <circle
              cx={g.cx}
              cy={g.cy}
              r={g.R}
              className="ring-track"
              strokeWidth={g.W}
            />
            <circle
              cx={g.cx}
              cy={g.cy}
              r={g.R - g.W * 1.5}
              className="ring-orbit"
              style={{ transformOrigin: `${g.cx}px ${g.cy}px` }}
            />
            <motion.g style={{ opacity: whole }}>
              <Grow
                d={arc(g.cx, g.cy, g.R, 0, 360)}
                p={p}
                a={0.01}
                b={0.13}
                className="ring-whole"
                width={g.W}
              />
            </motion.g>
            {g.arcs.map((a, i) => (
              <Share key={i} i={i} a={a} g={g} split={split} p={p} />
            ))}
            {Array.from({ length: DOTS }, (_, j) => (
              <Deposit key={j} j={j} g={g} p={p} />
            ))}
          </svg>
          <Center g={g} p={p} step={step} />
          {g.arcs.map((a, i) => (
            <ShareLabel key={i} i={i} a={a} g={g} p={p} narrow={narrow} />
          ))}
          <Mine g={g} p={p} narrow={narrow} />
        </>
      ) : null}
    </div>
  );
}

type G = ReturnType<typeof layout>;
type A = G["arcs"][number];

function Share({
  i,
  a,
  g,
  split,
  p,
}: {
  i: number;
  a: A;
  g: G;
  split: MotionValue<number>;
  p: MotionValue<number>;
}) {
  const [ux, uy] = polar(0, 0, 1, a.mid);
  const x = useTransform(split, (t) => ux * g.push * t);
  const y = useTransform(split, (t) => uy * g.push * t);
  const show = useTransform(p, [SPLIT_A, SPLIT_A + 0.03], [0, 1], {
    clamp: true,
  });
  const fade = useTransform(
    p,
    [DOTS_A, DOTS_A + 0.08],
    [1, i === 0 ? 0.16 : 0.45],
    { clamp: true },
  );
  const opacity = useTransform(
    [show, fade] as MotionValue<number>[],
    ([s, f]: number[]) => s * f,
  );
  const gap = 1.4;
  return (
    <motion.path
      d={arc(g.cx, g.cy, g.R, a.a0 + gap, a.a1 - gap)}
      fill="none"
      stroke={a.color}
      strokeWidth={g.W}
      strokeLinecap="butt"
      style={{ x, y, opacity }}
    />
  );
}

function Deposit({ j, g, p }: { j: number; g: G; p: MotionValue<number> }) {
  const a0 = g.arcs[0].a0 + 5;
  const a1 = g.arcs[0].a1 - 5;
  const ang = a0 + ((a1 - a0) * j) / (DOTS - 1);
  const [ux, uy] = polar(0, 0, 1, g.arcs[0].mid);
  const [x, y] = polar(g.cx + ux * g.push, g.cy + uy * g.push, g.R, ang);
  const mine = j === MINE_DOT;
  const at = DOTS_A + (j / DOTS) * 0.12;
  const t = useSeg(p, at, at + 0.03);
  const pick = useSeg(p, 0.76, 0.82);
  const scale = useTransform(
    [t, pick] as MotionValue<number>[],
    ([a, b]: number[]) => a * (mine ? 1 + b * 0.9 : 1),
  );
  const halo = useTransform(pick, [0, 1], [0, 1]);
  return (
    <g>
      {mine ? (
        <motion.circle
          cx={x}
          cy={y}
          r={g.W * 1.15}
          className="dot-halo"
          style={{ scale: halo, opacity: halo }}
        />
      ) : null}
      <motion.circle
        cx={x}
        cy={y}
        r={g.W * 0.36}
        className={mine ? "dot mine" : "dot"}
        style={{ scale, opacity: t }}
      />
    </g>
  );
}

function Center({
  g,
  p,
  step,
}: {
  g: G;
  p: MotionValue<number>;
  step: number;
}) {
  const sale = useTransform(useSeg(p, 0.1, 0.22), (v) => v * SALE);
  const show = useSeg(p, 0.06, 0.12);
  const late = step >= 3;
  return (
    <motion.div
      className="ring-center"
      style={{ left: g.cx, top: g.cy, opacity: show }}
    >
      <div className="anchor">
        <AnimatePresence mode="wait" initial={false}>
          {late ? (
            <motion.div
              key="rest"
              className="ring-center-in"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.3 }}
            >
              <span className="ring-cap">te llegan</span>
              <span className="ring-n num">{pesos(MINE - ADVANCE)}</span>
              <span className="ring-cap">
                {pesos(MINE)} − {pesos(ADVANCE)} de anticipo
              </span>
            </motion.div>
          ) : (
            <motion.div
              key="sale"
              className="ring-center-in"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.3 }}
            >
              <span className="ring-cap">la venta</span>
              <Count value={sale} format={pesos} className="ring-n num" />
              <span className="ring-cap">
                {KG} kg × {pesos(PRICE)} · ejemplo
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

function ShareLabel({
  i,
  a,
  g,
  p,
  narrow,
}: {
  i: number;
  a: A;
  g: G;
  p: MotionValue<number>;
  narrow: boolean;
}) {
  const at = SPLIT_A + 0.06 + i * 0.03;
  const show = useSeg(p, at, at + 0.05);
  const money = useTransform(
    useSeg(p, at, at + 0.08),
    (v) => v * SALE * (a.pct / 100),
  );
  // On a phone the legend gives way to the last step's longer text.
  const dimTo = narrow ? 0 : i === 0 ? 1 : 0.4;
  const dim = useTransform(p, [DOTS_A, DOTS_A + 0.06], [1, dimTo], {
    clamp: true,
  });
  const opacity = useTransform(
    [show, dim] as MotionValue<number>[],
    ([s, d]: number[]) => s * d,
  );
  const y = useTransform(show, [0, 1], [8, 0]);
  if (narrow) {
    // On a phone the labels sit in a legend under the ring.
    const col = i % 2;
    const row = Math.floor(i / 2);
    return (
      <motion.div
        className="share-legend"
        style={{
          left: col ? "52%" : "8%",
          top: g.cy + g.R + g.W + 18 + row * 44,
          opacity,
          y,
        }}
      >
        <i style={{ background: a.color }} />
        <span className="share-legend-text">
          <span className="share-legend-top">
            <span className="share-pct">{a.pct} %</span>
            <Count value={money} format={pesos} className="num share-money" />
          </span>
          <span className="share-who">{a.who}</span>
        </span>
      </motion.div>
    );
  }
  const [x0, y0] = polar(g.cx, g.cy, g.R + g.W / 2 + g.push + 22, a.mid);
  const right = a.mid < 180;
  return (
    <motion.div
      className={`share-label ${right ? "right" : "left"}`}
      style={{ left: x0, top: y0, opacity, y }}
    >
      <div className="anchor">
        <span
          className="share-pct"
          style={{ color: i === 1 ? "#4d7c0f" : a.color }}
        >
          {a.pct} %
        </span>
        <span className="share-sub">
          <Count value={money} format={pesos} className="num share-money" />
          <span>{a.who}</span>
        </span>
      </div>
    </motion.div>
  );
}

function Mine({
  g,
  p,
  narrow,
}: {
  g: G;
  p: MotionValue<number>;
  narrow: boolean;
}) {
  const a0 = g.arcs[0].a0 + 5;
  const a1 = g.arcs[0].a1 - 5;
  const ang = a0 + ((a1 - a0) * MINE_DOT) / (DOTS - 1);
  const [ux, uy] = polar(0, 0, 1, g.arcs[0].mid);
  const [x, y] = polar(
    g.cx + ux * g.push,
    g.cy + uy * g.push,
    g.R + g.W * (narrow ? 1.6 : 2.2),
    ang,
  );
  const show = useSeg(p, 0.78, 0.84);
  const value = useTransform(useSeg(p, 0.8, 0.9), (v) => v * MINE);
  const scale = useTransform(show, [0, 1], [0.85, 1]);
  return (
    <motion.div
      className={`mine-label ${ang < 180 ? "right" : "left"}`}
      style={{ left: x, top: y, opacity: show, scale }}
    >
      <div className="anchor">
        <span className="mine-who">Tú · {MINE_G} g</span>
        <Count value={value} format={pesos} className="mine-n num" />
      </div>
    </motion.div>
  );
}
