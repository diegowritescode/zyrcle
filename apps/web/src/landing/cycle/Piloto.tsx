// Piloto: the ring closes into Zyrcle's mark, and the lime dot, the bottle each person adds, lands
// last. Then the call for a pilot campus.
import { motion, useTransform } from "framer-motion";
import { CONTACT_WHATSAPP, REPO_URL as REPO } from "@/lib/config";
import { Z_DOT, Z_PATH, Z_STROKE } from "@/lib/brand";
import { Scene, Title } from "./kit";
import { useScene, useSeg } from "./hooks";

const DEMO = "/recycling";
const WHATSAPP_TEXT = "Hola, vi la página de Zyrcle y me interesa hablar de un piloto en mi campus.";

export function Piloto() {
  return (
    <Scene id="piloto" length={2} tone="forest" label="Un campus piloto" className="pilot-scene">
      <Stage />
    </Scene>
  );
}

function Stage() {
  const { progress: p, enter } = useScene();
  const draw = useSeg(p, 0.02, 0.55);
  const dot = useTransform(p, [0.55, 0.63, 0.68], [0, 1.3, 1], { clamp: true });
  const halo = useTransform(p, [0.6, 0.8], [0, 1], { clamp: true });
  const text = useSeg(enter, 0.55, 1);
  const actions = useSeg(enter, 0.75, 1);
  return (
    <div className="rs-stage pilot-stage">
      <svg className="pilot-mark" viewBox="-8 -8 80 80" aria-hidden="true">
        <path d={Z_PATH} className="mark-ghost" fill="none" strokeWidth={Z_STROKE} strokeLinecap="round" strokeLinejoin="round" />
        <motion.path
          d={Z_PATH}
          className="mark-draw"
          fill="none"
          strokeWidth={Z_STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ pathLength: draw, opacity: useTransform(draw, (v) => (v > 0.002 ? 1 : 0)) }}
        />
        <motion.circle cx={Z_DOT.x} cy={Z_DOT.y} r={Z_DOT.r * 2.6} className="mark-halo" style={{ scale: halo, opacity: useTransform(halo, [0, 1], [0.6, 0]) }} />
        <motion.circle cx={Z_DOT.x} cy={Z_DOT.y} r={Z_DOT.r} className="mark-dot" style={{ scale: dot }} />
      </svg>
      <motion.div className="pilot-copy" style={{ opacity: text, y: useTransform(text, [0, 1], [30, 0]) }}>
        <p className="eyebrow">Piloto</p>
        <Title text="Lleva Zyrcle *a tu campus.*" />
        <p className="pilot-text">
          Buscamos la primera universidad para un piloto pequeño y medible. Zyrcle pone el software y el reporte; el punto, el centro de
          acopio y las reglas los definimos juntos.
        </p>
        <motion.div className="actions" style={{ opacity: actions, y: useTransform(actions, [0, 1], [16, 0]) }}>
          {CONTACT_WHATSAPP ? (
            <a className="btn primary" href={`https://wa.me/${CONTACT_WHATSAPP}?text=${encodeURIComponent(WHATSAPP_TEXT)}`} target="_blank" rel="noopener">
              Escríbenos por WhatsApp
            </a>
          ) : null}
          <a className={CONTACT_WHATSAPP ? "btn ghost" : "btn primary"} href={DEMO}>
            Probar la demo en vivo
          </a>
          <a className="btn ghost" href={REPO} target="_blank" rel="noopener">
            Ver el código
          </a>
        </motion.div>
      </motion.div>
    </div>
  );
}
