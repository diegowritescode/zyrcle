import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ease, onStory, startStory, story } from "./story";
import { CampusLabels, PhoneOverlay, ScrollCue } from "./ui/Overlays";
import { Cycle } from "./cycle/Cycle";
import { Footer, Logo } from "./ui/Sections";
import { Words } from "./ui/Words";

const Scene = lazy(() => import("./scene/Scene").then((m) => ({ default: m.Scene })));

const DEMO = "/recycling";
import "./landing.css";

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

const MOMENTS = [
  {
    n: "01",
    kicker: "El gesto",
    title: "Una botella *menos* en la basura común.",
    text: "Todo empieza en el campus, con alguien que decide reciclar. Antes de lanzar, abre la app y escanea el código QR del contenedor: así ese depósito queda a su nombre.",
  },
  {
    n: "02",
    kicker: "El contenedor",
    title: "El contenedor *pesa y revisa* lo que entra.",
    text: "La báscula registra los gramos exactos. Un sensor de metal, una cámara y un sensor de distancia confirman que es plástico y no una piedra. Si algo no cuadra, el depósito no se paga.",
    fine: "Hoy los sensores corren en un simulador que habla el mismo protocolo que usará el hardware.",
  },
  {
    n: "03",
    kicker: "El pago",
    title: "Y te paga un anticipo *en segundos.*",
    text: "Apenas termina el depósito, llega a tu app la mitad del valor estimado del material. Cuando el centro de acopio compra la bolsa, te llega el resto de tu parte, según los gramos que aportaste.",
    fine: "Lo gastas en los comercios del campus con un QR, y ellos lo cambian a pesos.",
  },
  {
    n: "04",
    kicker: "El campus",
    title: "Un campus entero, *con cada kilo trazado.*",
    text: "Cada punto tiene tres contenedores: plásticos, latas y papel y cartón. El recolector lleva las bolsas, ya pesadas por el contenedor, al centro de acopio. Cada mes, la universidad recibe un certificado que cualquiera puede verificar.",
  },
];

export default function Landing() {
  const storyRef = useRef<HTMLElement>(null);
  const webgl = useMemo(hasWebGL, []);
  const [fontsReady, setFontsReady] = useState(false);

  useEffect(() => startStory(storyRef.current!), []);
  useEffect(() => {
    // Each caption's heading assembles as its moment arrives.
    const caps = Array.from(document.querySelectorAll<HTMLElement>("[data-caption]"));
    return onStory((t) => {
      caps.forEach((el, k) => {
        const p = story.reduced ? 1 : ease(t, k + 1 - 0.32, k + 1 + 0.08);
        el.style.setProperty("--p", p.toFixed(3));
      });
    });
  }, []);
  useEffect(() => {
    // Over the light 3D scene the bar keeps fixed light colors; over the scenes below it follows
    // the theme, and over the dark scenes it turns light on dark.
    const nav = document.querySelector<HTMLElement>(".nav");
    const solid = document.querySelector<HTMLElement>(".solid");
    const tones = Array.from(document.querySelectorAll<HTMLElement>(".cycle [data-tone]"));
    const check = () => {
      if (!nav || !solid) return;
      if (solid.getBoundingClientRect().top > 64) {
        nav.dataset.over = "scene";
        return;
      }
      const under = tones.find((el) => {
        const r = el.getBoundingClientRect();
        return r.top <= 40 && r.bottom > 40;
      });
      nav.dataset.over = under && under.dataset.tone !== "sage" ? "dark" : "solid";
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);
  useEffect(() => {
    // The bin's screen and stickers are drawn with the page fonts, so wait for them (briefly).
    let done = false;
    const go = () => {
      if (!done) {
        done = true;
        setFontsReady(true);
      }
    };
    document.fonts?.ready.then(go, go);
    const t = setTimeout(go, 1800);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="landing">
      <div className={`scene-wrap${webgl ? "" : " no-webgl"}`} aria-hidden="true">
        {webgl && fontsReady ? (
          <Suspense fallback={null}>
            <Scene />
          </Suspense>
        ) : null}
      </div>

      <header className="nav">
        <div className="wrap nav-row">
          <a className="brand" href="#inicio" aria-label="Zyrcle, inicio">
            <Logo />
            <span>zyrcle</span>
          </a>
          <nav aria-label="Secciones">
            <a href="#momento-1">Cómo funciona</a>
            <a href="#reparto">Reparto</a>
            <a href="#para-quien">Para quién</a>
            <a href="#verificable">Verificable</a>
            <a href="#estado">Estado</a>
          </nav>
          {/* The guide says where each person's part is (docs/adr/0051); it stays in the bar on a phone,
              where the section links above are hidden. */}
          <a className="nav-enter nav-guide" href="/guia">
            Guía
          </a>
          <a className="nav-enter" href="/entrar">
            Entrar
          </a>
          <a className="btn small primary" href="#piloto">
            <span className="long">Hablemos de un piloto</span>
            <span className="short">Piloto</span>
          </a>
        </div>
      </header>

      <main>
        <section className="story" ref={storyRef} aria-label="Cómo funciona Zyrcle">
          <div className="block hero" data-block id="inicio">
            <div className="wrap">
              <div className="hero-copy">
                <p className="eyebrow">Reciclaje que paga · Medellín</p>
                <h1 className="hero-title" aria-label="Tira la botella. El contenedor te paga.">
                  <span className="line" style={{ "--i": 0 } as CSSProperties} aria-hidden="true">
                    <span>Tira la botella.</span>
                  </span>
                  <span className="line" style={{ "--i": 1 } as CSSProperties} aria-hidden="true">
                    <span>El contenedor</span>
                  </span>
                  <span className="line" style={{ "--i": 2 } as CSSProperties} aria-hidden="true">
                    <span className="accent hl">te paga.</span>
                  </span>
                </h1>
                <p className="hero-sub">
                  Zyrcle pesa lo que reciclas en un contenedor inteligente, te paga un anticipo en segundos y sigue cada
                  kilo hasta el centro de acopio que lo compra. Cuando se vende, te llega el resto.
                </p>
                <div className="actions">
                  <a className="btn primary" href="#momento-1">
                    Ver cómo funciona
                  </a>
                  <a className="btn ghost" href={DEMO}>
                    Probar la demo
                  </a>
                </div>
                <ul className="hero-meta">
                  <li>65 % de cada venta para quien recicla</li>
                  <li>Anticipo en segundos</li>
                  <li>Cada kilo verificable</li>
                </ul>
              </div>
            </div>
            <ScrollCue />
          </div>

          {MOMENTS.map((m, i) => (
            <div key={m.n} className={`block step step-${i + 1}`} data-block id={`momento-${i + 1}`}>
              <div className="wrap">
                <article className="caption" data-caption={i + 1}>
                  <div className="cap-top">
                    <span className="cap-num num">{m.n}</span>
                    <span className="kicker">{m.kicker}</span>
                    <span className="cap-dots" aria-hidden="true">
                      {MOMENTS.map((_, d) => (
                        <i key={d} className={d === i ? "on" : d < i ? "done" : undefined} />
                      ))}
                    </span>
                  </div>
                  <Words text={m.title} />
                  <p>{m.text}</p>
                  {m.fine ? <p className="fine">{m.fine}</p> : null}
                </article>
              </div>
            </div>
          ))}
        </section>

        <PhoneOverlay />
        <CampusLabels />

        <div className="solid">
          <Cycle />
          <Footer />
        </div>
      </main>
    </div>
  );
}
