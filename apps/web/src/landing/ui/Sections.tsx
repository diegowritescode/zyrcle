// The landing's footer and the mark used in its bar. The scenes below the 3D story live in roots/.
import { LIME, Z_DOT, Z_PATH, Z_STROKE } from "@/lib/brand";
import { ANDROID_APK_URL } from "@/lib/config";

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap foot-row">
        <span className="brand-sm">
          <Logo /> zyrcle
        </span>
        <span>Medellín, Colombia · 2026</span>
        {/* Every door, for whoever scrolled to the end looking for theirs (docs/adr/0051). */}
        <nav className="foot-links" aria-label="Zyrcle">
          <a href="/guia">Guía</a>
          <a href={ANDROID_APK_URL}>App de Android</a>
          <a href="/entrar">Entrar</a>
          <a href="/center">Centros de acopio</a>
          <a href="/console">Consola</a>
          <a href="/privacidad">Datos personales</a>
        </nav>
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
