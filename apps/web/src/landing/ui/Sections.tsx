// The landing's footer and the mark used in its bar. The scenes below the 3D story live in roots/.
import { LIME, Z_DOT, Z_PATH, Z_STROKE } from "@/lib/brand";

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
