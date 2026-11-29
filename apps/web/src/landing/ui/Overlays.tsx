// HTML layers that ride on top of the 3D scene, driven by the same story clock:
// the phone with the payment notification (moment 3) and the labels over the campus (moment 4).
import { useEffect, useRef } from "react";
import { backOut, ease, onStory, seg } from "../story";
import { LIME, Z_DOT, Z_PATH, Z_STROKE } from "@/lib/brand";

export function PhoneOverlay() {
  const wrap = useRef<HTMLDivElement>(null);
  const dim = useRef<HTMLDivElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const math = useRef<HTMLDivElement>(null);
  const rest = useRef<HTMLDivElement>(null);
  const amount = useRef<HTMLSpanElement>(null);

  useEffect(
    () =>
      onStory((t) => {
        const enter = ease(t, 3.0, 3.18);
        const exit = ease(t, 3.88, 4.04);
        const shown = enter * (1 - exit);
        if (dim.current) dim.current.style.opacity = String(shown * 0.92);
        if (wrap.current) {
          wrap.current.style.opacity = String(shown);
          wrap.current.style.visibility = shown > 0.001 ? "visible" : "hidden";
          wrap.current.style.transform = `translate3d(0, ${((1 - enter) * 36 - exit * 18).toFixed(2)}vh, 0) rotate(${((1 - enter) * 4).toFixed(2)}deg)`;
        }
        const pop = (el: HTMLElement | null, a: number) => {
          if (!el) return;
          const x = seg(t, a, a + 0.1);
          const s = x === 0 ? 0 : backOut(x);
          el.style.opacity = String(Math.min(1, x * 2.5));
          el.style.transform = `translate3d(0, ${((1 - s) * 22).toFixed(2)}px, 0) scale(${(0.92 + 0.08 * s).toFixed(4)})`;
        };
        pop(note.current, 3.2);
        pop(math.current, 3.42);
        pop(rest.current, 3.58);
        if (amount.current) {
          const v = Math.round(12 * ease(t, 3.22, 3.34));
          const s = `$${v}`;
          if (amount.current.textContent !== s) amount.current.textContent = s;
        }
      }),
    [],
  );

  return (
    <>
      <div className="phone-dim" ref={dim} aria-hidden="true" />
      <div className="phone-layer" ref={wrap} aria-hidden="true">
        <div className="phone">
          <div className="phone-bar">
            <span>10:24</span>
            <span className="phone-icons">
              <i /> <i /> <i />
            </span>
          </div>
          <div className="phone-clock">
            <span className="phone-date">lunes 30 de noviembre</span>
            <span className="phone-time">10:24</span>
          </div>
          <div className="notice" ref={note}>
            <div className="notice-head">
              <span className="app-icon">
                <svg viewBox="0 0 64 64">
                  <path d={Z_PATH} fill="none" stroke="#ffffff" strokeWidth={Z_STROKE + 1} strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx={Z_DOT.x + 1} cy={Z_DOT.y} r={Z_DOT.r + 0.6} fill={LIME} />
                </svg>
              </span>
              <span>Zyrcle</span>
              <span className="notice-when">ahora</span>
            </div>
            <p className="notice-title">
              Recibiste <span ref={amount}>$12</span> de anticipo
            </p>
            <p className="notice-body">1 botella PET · 25 g en el Punto Plaza Central</p>
          </div>
          <div className="notice notice-soft" ref={math}>
            <p className="notice-kicker">Cómo se calcula</p>
            <p className="notice-math">
              25 g × $1.000/kg × 50 % = <b>$12</b>
            </p>
          </div>
          <div className="notice notice-soft" ref={rest}>
            <p className="notice-kicker">Lo que sigue</p>
            <p className="notice-body">Cuando el centro de acopio compre la bolsa, te llega el resto de tu parte.</p>
          </div>
          <div className="phone-home" />
        </div>
      </div>
    </>
  );
}

const LABELS = [
  { id: "station", title: "Punto Zyrcle", sub: "plásticos · latas · papel y cartón" },
  { id: "hall", title: "Tu universidad", sub: "recibe el 10 % de cada venta" },
  { id: "collector", title: "Recolector", sub: "lleva las bolsas · 15 %" },
  { id: "center", title: "Centro de acopio", sub: "compra el material" },
];

export function CampusLabels() {
  return (
    <div className="labels" aria-hidden="true">
      {LABELS.map((l) => (
        <div key={l.id} className="label" data-label={l.id} style={{ opacity: 0 }}>
          <b>{l.title}</b>
          <span>{l.sub}</span>
        </div>
      ))}
    </div>
  );
}

export function ScrollCue() {
  const el = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      onStory((t) => {
        if (el.current) el.current.style.opacity = String(1 - ease(t, 0.55, 0.75));
      }),
    [],
  );
  return (
    <div className="cue" ref={el} aria-hidden="true">
      <span>Baja para ver la historia</span>
      <i />
    </div>
  );
}
