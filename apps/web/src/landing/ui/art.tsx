// The 2D illustrations for the scroll-told sections. Flat shapes in the same palette as the 3D
// scene. Each one receives p, from 0 to 1 across its section's steps, and moves its own parts.
import { useLayoutEffect, useRef } from "react";
import { ease } from "../story";
import { LIME, Z_DOT, Z_PATH, Z_STROKE } from "@/lib/brand";
import type { ArtProps } from "./Scrolly";

const money = (v: number) => `$${Math.round(v).toLocaleString("es-CO")}`;
const setText = (el: Element | null, s: string) => {
  if (el && el.textContent !== s) el.textContent = s;
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function useParts(register: ArtProps["register"], build: (q: <T extends SVGElement>(k: string) => T) => (p: number) => void) {
  const root = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = root.current!;
    const q = <T extends SVGElement>(k: string) => svg.querySelector(`[data-k="${k}"]`) as T;
    register(build(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return root;
}

function show(el: SVGElement | null, k: number) {
  if (el) el.style.opacity = k.toFixed(3);
}

// ---------- Shared pieces ----------

function Sack({ dashed }: { dashed?: boolean }) {
  return (
    <g>
      {[
        [-24, -52, -14],
        [4, -62, 4],
        [28, -50, 16],
      ].map(([x, y, r], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
          <rect x="-11" y="-48" width="22" height="50" rx="8" className="a-bottle" />
          <rect x="-5" y="-60" width="10" height="14" rx="3" className="a-bottle" />
          <rect x="-6.5" y="-68" width="13" height="9" rx="2.5" fill="#2f7ad1" />
        </g>
      ))}
      <path
        d="M-66,100 C-94,40 -72,-20 -38,-46 L38,-46 C72,-20 94,40 66,100 Z"
        className="a-sack"
        strokeDasharray={dashed ? "8 7" : undefined}
      />
      <rect x="-38" y="-58" width="76" height="16" rx="8" fill="#2c6e31" />
    </g>
  );
}

function Icon({ kind }: { kind: string }) {
  switch (kind) {
    case "people":
      return (
        <g fill="currentColor">
          <circle cx="-9" cy="-11" r="6.5" />
          <circle cx="9" cy="-11" r="6.5" />
          <rect x="-19" y="-2" width="19" height="17" rx="8.5" />
          <rect x="0" y="-2" width="19" height="17" rx="8.5" />
        </g>
      );
    case "cart":
      return (
        <g fill="currentColor">
          <rect x="-19" y="-11" width="28" height="18" rx="3" />
          <circle cx="-12" cy="12" r="5" />
          <circle cx="4" cy="12" r="5" />
          <path d="M9,-6 L21,-15" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case "uni":
      return (
        <g fill="currentColor">
          <path d="M-21,-6 L0,-20 L21,-6 Z" />
          {[-15, -5, 5, 15].map((x) => (
            <rect key={x} x={x - 2.2} y="-3" width="4.4" height="15" />
          ))}
          <rect x="-21" y="12" width="42" height="5" rx="1" />
        </g>
      );
    case "ring":
      return (
        <g transform="translate(-14.5 -14.5) scale(0.45)">
          <path d={Z_PATH} fill="none" stroke="currentColor" strokeWidth={Z_STROKE + 1.5} strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={Z_DOT.x} cy={Z_DOT.y} r={Z_DOT.r + 0.8} fill={LIME} />
        </g>
      );
    case "house":
      return (
        <g fill="currentColor">
          <path d="M-21,-4 L0,-19 L21,-4 Z" />
          <rect x="-17" y="-4" width="34" height="21" />
          <rect x="-6" y="5" width="12" height="12" className="a-cut" />
        </g>
      );
    case "shop":
      return (
        <g fill="currentColor">
          <path d="M-21,-16 L21,-16 L24,-4 C24,2 14,2 14,-4 C14,2 4,2 4,-4 C4,2 -6,2 -6,-4 C-6,2 -16,2 -16,-4 C-16,2 -24,2 -24,-4 Z" />
          <rect x="-18" y="2" width="36" height="16" rx="2" />
          <rect x="-12" y="7" width="9" height="11" className="a-cut" />
        </g>
      );
    default:
      return null;
  }
}

// ---------- Reparto: from a bag to four shares ----------

const PCT = [65, 15, 10, 10];
const AMOUNTS = [5200, 1200, 800, 800];
const COLORS = ["#84cc16", "#10b981", "#2c6e31", "#9aaa96"];
const NAMES = ["Quien recicla", "Recolector", "Universidad", "Operación"];
const ICONS = ["people", "cart", "uni", "ring"];
const TX = [105, 235, 365, 495];
const BAR_X = 60;
const BAR_W = 480;
const BAR_Y = 96;
const CENTERS = (() => {
  const avail = BAR_W - 18;
  let x = BAR_X;
  return PCT.map((p) => {
    const w = (avail * p) / 100;
    const c = x + w / 2;
    x += w + 6;
    return c;
  });
})();

export function SplitArt({ register }: ArtProps) {
  const root = useParts(register, (q) => {
    const bag = q<SVGGElement>("bag");
    const tag = q("tag");
    const house = q("house");
    const price = q("price");
    const priceT = q("price-t");
    const sceneA = q("sceneA");
    const sceneB = q("sceneB");
    const segs = PCT.map((_, i) => q(`seg${i}`));
    const segT = PCT.map((_, i) => q(`segt${i}`));
    const wires = PCT.map((_, i) => q<SVGPathElement>(`wire${i}`));
    const lens = wires.map((w) => w.getTotalLength());
    wires.forEach((w, i) => (w.style.strokeDasharray = `${lens[i]}`));
    const toks = PCT.map((_, i) => q(`tok${i}`));
    const amts = PCT.map((_, i) => q(`amt${i}`));
    const halo = q("halo");
    const receipt = q("receipt");
    const rows = [0, 1, 2, 3].map((j) => q(`row${j}`));
    return (p) => {
      const a0 = ease(p, 0.02, 0.17);
      const a1 = ease(p, 0.27, 0.42);
      bag.setAttribute("transform", `translate(${(100 + a0 * 70 + a1 * 150).toFixed(1)} 330) scale(${(1 - a1 * 0.4).toFixed(3)})`);
      show(tag, 1 - a1);
      const h = ease(p, 0.2, 0.32);
      house.setAttribute("transform", `translate(440 ${(440 + (1 - h) * 26).toFixed(1)})`);
      show(house, h);
      const pr = ease(p, 0.34, 0.44);
      price.setAttribute("transform", `translate(440 ${(150 + (1 - pr) * 16).toFixed(1)})`);
      show(price, pr);
      setText(priceT, money(8000 * ease(p, 0.34, 0.47)));
      const out = ease(p, 0.5, 0.56);
      show(sceneA, 1 - out);
      sceneA.setAttribute("transform", `translate(0 ${(-out * 40).toFixed(1)})`);
      show(sceneB, ease(p, 0.52, 0.58));

      const k2 = ease(p, 0.54, 0.62);
      const gap = 6 * k2;
      const avail = BAR_W - gap * 3;
      let x = BAR_X;
      segs.forEach((s, i) => {
        const w = (avail * PCT[i]) / 100;
        s.setAttribute("x", x.toFixed(2));
        s.setAttribute("width", w.toFixed(2));
        segT[i].setAttribute("x", (PCT[i] > 20 ? x + 12 : x + w / 2).toFixed(2));
        show(segT[i], k2);
        x += w + gap;
      });
      const d = ease(p, 0.76, 0.84);
      wires.forEach((w, i) => {
        const k3 = ease(p, 0.6 + i * 0.025, 0.7 + i * 0.025);
        w.style.strokeDashoffset = (lens[i] * (1 - k3)).toFixed(1);
        show(w, i === 0 ? 1 : 1 - 0.6 * d);
        const tk = ease(p, 0.66 + i * 0.025, 0.72 + i * 0.025);
        toks[i].setAttribute("transform", `translate(${TX[i]} 292) scale(${(0.7 + 0.3 * tk).toFixed(3)})`);
        show(toks[i], tk * (i === 0 ? 1 : 1 - 0.62 * d));
        setText(amts[i], money(AMOUNTS[i] * ease(p, 0.66, 0.76)));
      });
      show(halo, d);
      const rc = ease(p, 0.78, 0.86);
      receipt.setAttribute("transform", `translate(100 ${(404 + (1 - rc) * 30).toFixed(1)})`);
      show(receipt, rc);
      rows.forEach((r, j) => show(r, ease(p, 0.82 + j * 0.03, 0.88 + j * 0.03)));
    };
  });

  return (
    <svg ref={root} viewBox="0 0 600 560" className="art">
      <g data-k="sceneA">
        <ellipse cx="300" cy="442" rx="250" ry="24" className="a-ground" />
        <g data-k="house" opacity="0">
          <ellipse cx="0" cy="2" rx="120" ry="10" className="a-shadow" />
          <rect x="-95" y="-150" width="190" height="150" fill="#d8cdb8" />
          <path d="M-112,-150 L0,-214 L112,-150 Z" fill="#7d8a62" />
          <rect x="-36" y="-92" width="72" height="92" fill="#3b4a3f" />
          <rect x="-72" y="-138" width="144" height="28" rx="6" fill="#84cc16" />
          <text y="-119" textAnchor="middle" className="a-sign">
            CENTRO DE ACOPIO
          </text>
        </g>
        <g data-k="price" opacity="0">
          <text y="-44" textAnchor="middle" className="a-mono">
            PAGA
          </text>
          <rect x="-86" y="-32" width="172" height="64" rx="18" fill="#1e4d22" />
          <text data-k="price-t" y="11" textAnchor="middle" className="a-price">
            $0
          </text>
        </g>
        <g data-k="bag" transform="translate(100 330)">
          <Sack />
          <g data-k="tag" transform="translate(60 14)">
            <rect x="0" y="-18" width="114" height="36" rx="18" fill="#1e4d22" />
            <text x="57" y="5" textAnchor="middle" className="a-tag">
              8 kg · PET
            </text>
          </g>
        </g>
      </g>

      <g data-k="sceneB" opacity="0">
        <text x={BAR_X} y="78" className="a-mono">
          VENTA DE LA BOLSA
        </text>
        <text x={BAR_X + BAR_W} y="80" textAnchor="end" className="a-total">
          $8.000
        </text>
        {PCT.map((pct, i) => (
          <g key={i}>
            <rect data-k={`seg${i}`} x={BAR_X} y={BAR_Y} width="0" height="46" rx="10" fill={COLORS[i]} />
            <text
              data-k={`segt${i}`}
              x={BAR_X}
              y={BAR_Y + 29}
              textAnchor={pct > 20 ? "start" : "middle"}
              className={`a-seg${i === 2 ? " light" : ""}${pct > 20 ? "" : " small"}`}
              opacity="0"
            >
              {pct} %
            </text>
          </g>
        ))}
        {PCT.map((_, i) => (
          <path
            key={i}
            data-k={`wire${i}`}
            d={`M${CENTERS[i].toFixed(1)},${BAR_Y + 46} C${CENTERS[i].toFixed(1)},200 ${TX[i]},196 ${TX[i]},250`}
            fill="none"
            stroke={COLORS[i]}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        ))}
        <circle data-k="halo" cx={TX[0]} cy="292" r="51" fill="none" stroke="#84cc16" strokeWidth="4" opacity="0" />
        {PCT.map((_, i) => (
          <g key={i} data-k={`tok${i}`} opacity="0" transform={`translate(${TX[i]} 292)`}>
            <circle r="40" fill={COLORS[i]} />
            <g color={i === 0 || i === 1 ? "#102117" : "#ffffff"}>
              <Icon kind={ICONS[i]} />
            </g>
            <text y="64" textAnchor="middle" className="a-name">
              {NAMES[i]}
            </text>
            <text data-k={`amt${i}`} y="90" textAnchor="middle" className="a-amt">
              $0
            </text>
          </g>
        ))}
        <g data-k="receipt" opacity="0" transform="translate(100 404)">
          <rect width="400" height="142" rx="16" className="a-card" />
          <g data-k="row0" opacity="0">
            <text x="20" y="32" className="a-label">Tu botella</text>
            <text x="380" y="32" textAnchor="end" className="a-value">25 g de 8.000 g</text>
          </g>
          <g data-k="row1" opacity="0">
            <text x="20" y="60" className="a-label">Tu parte del 65 %</text>
            <text x="380" y="60" textAnchor="end" className="a-value">$16</text>
          </g>
          <g data-k="row2" opacity="0">
            <text x="20" y="88" className="a-label">Anticipo ya recibido</text>
            <text x="380" y="88" textAnchor="end" className="a-value">− $12</text>
          </g>
          <g data-k="row3" opacity="0">
            <line x1="20" x2="380" y1="104" y2="104" className="a-rule" />
            <text x="20" y="129" className="a-strong">Te llega al vender</text>
            <text x="380" y="131" textAnchor="end" className="a-big">$4</text>
          </g>
        </g>
      </g>
    </svg>
  );
}

// ---------- Para quién: the circle that closes ----------

const CX = 300;
const CY = 282;
const R = 160;
const NODES = [
  { name: "Universidad", angle: -90, color: "#2c6e31", icon: "uni", title: ["El punto vive", "en tu campus"], sub: "10 % DE CADA VENTA" },
  { name: "Recolector", angle: 0, color: "#10b981", icon: "cart", title: ["Las bolsas", "viajan pesadas"], sub: "15 % DE CADA VENTA" },
  { name: "Centro de acopio", angle: 90, color: "#cb7d62", icon: "house", title: ["La compra queda", "registrada"], sub: "MATERIAL SEPARADO" },
  { name: "Comercios", angle: 180, color: "#84cc16", icon: "shop", title: ["La plata vuelve", "al campus"], sub: "COBROS CON QR" },
];
const CIRC = 2 * Math.PI * R;

export function CircleArt({ register, active }: ArtProps) {
  const root = useParts(register, (q) => {
    const arc = q("arc");
    const dot = q("dot");
    return (p) => {
      const prog = Math.min(1, p * 1.02);
      arc.style.strokeDashoffset = (CIRC * (1 - prog)).toFixed(1);
      const a = ((-90 + 360 * prog) * Math.PI) / 180;
      dot.setAttribute("transform", `translate(${(CX + R * Math.cos(a)).toFixed(1)} ${(CY + R * Math.sin(a)).toFixed(1)})`);
    };
  });
  const node = NODES[active] ?? NODES[0];
  return (
    <svg ref={root} viewBox="0 0 600 560" className="art">
      <circle cx={CX} cy={CY} r={R} fill="none" className="a-track" strokeWidth="10" />
      <circle
        data-k="arc"
        cx={CX}
        cy={CY}
        r={R}
        fill="none"
        stroke="#84cc16"
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={CIRC.toFixed(1)}
        strokeDashoffset={CIRC.toFixed(1)}
        transform={`rotate(-90 ${CX} ${CY})`}
      />
      <g key={active} className="a-center">
        <text x={CX} y={CY - 18} textAnchor="middle" className="a-ctitle">
          {node.title[0]}
        </text>
        <text x={CX} y={CY + 12} textAnchor="middle" className="a-ctitle">
          {node.title[1]}
        </text>
        <text x={CX} y={CY + 46} textAnchor="middle" className="a-mono strong">
          {node.sub}
        </text>
      </g>
      {NODES.map((n, i) => {
        const a = (n.angle * Math.PI) / 180;
        const x = CX + R * Math.cos(a);
        const y = CY + R * Math.sin(a);
        const state = i === active ? " on" : i < active ? " done" : "";
        return (
          <g key={n.name} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
            <g className={`a-node${state}`} style={{ ["--c" as string]: n.color }}>
              <circle r="44" className="a-node-c" />
              <g className="a-node-i">
                <Icon kind={n.icon} />
              </g>
            </g>
            <text y="82" textAnchor="middle" className={`a-name${i === active ? " on" : ""}`}>
              {n.name}
            </text>
          </g>
        );
      })}
      <g data-k="dot" transform={`translate(${CX} ${CY - R})`}>
        <circle r="12" fill="#84cc16" className="a-dot" />
        <circle r="4" fill="#1e4d22" />
      </g>
    </svg>
  );
}

// ---------- Verificable: from sold bags to a fingerprint on the chain ----------

const ROWS = [
  ["PET", "182,4 kg"],
  ["Latas", "41,0 kg"],
  ["Papel y cartón", "96,2 kg"],
];

export function CertArt({ register }: ArtProps) {
  const root = useParts(register, (q) => {
    const sceneA = q("cA");
    const bags = [0, 1, 2].map((i) => q(`b${i}`));
    const doc = q("doc");
    const rows = ROWS.map((_, j) => q(`r${j}`));
    const co2 = q("co2");
    const co2t = q("co2t");
    const blocks = [0, 1, 2].map((i) => q(`blk${i}`));
    const last = q("blk-on");
    const hash = q("hash");
    const cloud = q("cloud");
    const link = q<SVGPathElement>("link");
    const linkLen = link.getTotalLength();
    link.style.strokeDasharray = `5 7`;
    const badge = q("badge");
    const chainT = q("chainT");
    return (p) => {
      bags.forEach((b, i) => {
        const k = ease(p, 0.02 + i * 0.05, 0.12 + i * 0.05);
        show(b, (i === 2 ? 0.55 : 1) * (0.45 + 0.55 * k));
        b.setAttribute("transform", `translate(${150 + i * 150} ${(300 + (1 - k) * 24).toFixed(1)}) scale(0.72)`);
      });
      const out = ease(p, 0.32, 0.4);
      show(sceneA, 1 - out);
      const dk = ease(p, 0.35, 0.45);
      const s2 = ease(p, 0.68, 0.78);
      doc.setAttribute(
        "transform",
        `translate(${(150 - 80 * s2).toFixed(1)} ${(64 + (1 - dk) * 30 - 6 * s2).toFixed(1)}) scale(${(1 - 0.14 * s2).toFixed(3)})`,
      );
      show(doc, dk);
      rows.forEach((r, j) => show(r, ease(p, 0.42 + j * 0.04, 0.48 + j * 0.04)));
      show(co2, ease(p, 0.54, 0.6));
      setText(co2t, `${Math.round(979 * ease(p, 0.55, 0.64))} kg`);
      blocks.forEach((b, i) => show(b, ease(p, 0.72 + i * 0.03, 0.78 + i * 0.03)));
      show(chainT, ease(p, 0.78, 0.84));
      const hk = ease(p, 0.8, 0.9);
      hash.setAttribute("transform", `translate(${lerp(200, 522, hk).toFixed(1)} ${lerp(398, 470, hk).toFixed(1)})`);
      show(hash, ease(p, 0.78, 0.82) * (1 - ease(p, 0.9, 0.93)));
      show(last, ease(p, 0.89, 0.93));
      show(cloud, ease(p, 0.84, 0.92));
      link.style.strokeDashoffset = String(linkLen * (1 - ease(p, 0.84, 0.92)));
      show(link, ease(p, 0.84, 0.88));
      show(badge, ease(p, 0.92, 0.98));
    };
  });

  return (
    <svg ref={root} viewBox="0 0 600 560" className="art">
      <g data-k="cA">
        <ellipse cx="300" cy="380" rx="250" ry="20" className="a-ground" />
        {[0, 1, 2].map((i) => (
          <g key={i} data-k={`b${i}`} opacity="0" transform={`translate(${150 + i * 150} 300) scale(0.72)`}>
            <Sack dashed={i === 2} />
            {i < 2 ? (
              <g transform="translate(58 -70)">
                <circle r="20" fill="#10b981" />
                <path d="M-8,0 L-2,6 L9,-6" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            ) : null}
            <text y="150" textAnchor="middle" className="a-name big">
              {i < 2 ? "vendida" : "en el punto"}
            </text>
          </g>
        ))}
        <text x="300" y="480" textAnchor="middle" className="a-mono strong">
          SOLO ENTRA LO QUE SE VENDIÓ
        </text>
      </g>

      <g data-k="doc" opacity="0" transform="translate(150 94)">
        <rect width="300" height="380" rx="20" className="a-card" />
        <g transform="translate(30 42)" color="#2c6e31">
          <Icon kind="ring" />
        </g>
        <text x="54" y="40" className="a-strong">Certificado de impacto</text>
        <text x="54" y="60" className="a-label small">Campus Norte · nov 2026 · ejemplo</text>
        <line x1="24" x2="276" y1="84" y2="84" className="a-rule" />
        {ROWS.map(([m, v], j) => (
          <g key={m} data-k={`r${j}`} opacity="0">
            <text x="24" y={120 + j * 34} className="a-label">{m}</text>
            <text x="276" y={120 + j * 34} textAnchor="end" className="a-value">{v}</text>
          </g>
        ))}
        <g data-k="co2" opacity="0">
          <line x1="24" x2="276" y1="222" y2="222" className="a-rule" />
          <text x="24" y="256" className="a-label">CO₂e evitado</text>
          <text data-k="co2t" x="24" y="306" className="a-huge">0 kg</text>
          <text x="24" y="340" className="a-mono">EPA WARM V16 · INDICATIVO</text>
        </g>
      </g>

      <path data-k="link" d="M330,190 C380,190 400,160 430,160" fill="none" stroke="#10b981" strokeWidth="3" opacity="0" />
      <g data-k="cloud" opacity="0" transform="translate(478 150)">
        <path d="M-46,18 C-62,18 -62,-6 -44,-8 C-42,-28 -14,-32 -4,-16 C6,-30 34,-24 32,-4 C50,-4 52,18 36,18 Z" className="a-cloud" />
        <text y="48" textAnchor="middle" className="a-name">copia en IPFS</text>
      </g>
      <g data-k="badge" opacity="0" transform="translate(478 292)">
        <circle r="24" fill="#10b981" />
        <path d="M-10,0 L-3,7 L11,-8" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <text y="50" textAnchor="middle" className="a-name">cualquiera lo verifica</text>
      </g>
      {[0, 1, 2].map((i) => (
        <g key={i} data-k={`blk${i}`} opacity="0" transform={`translate(${352 + i * 72} 444)`}>
          {i > 0 ? <line x1="-20" x2="0" y1="26" y2="26" className="a-link" /> : null}
          <rect width="52" height="52" rx="12" className="a-block" />
          <rect x="12" y="16" width="28" height="5" rx="2.5" className="a-block-l" />
          <rect x="12" y="27" width="18" height="5" rx="2.5" className="a-block-l" />
        </g>
      ))}
      <rect data-k="blk-on" x="496" y="444" width="52" height="52" rx="12" fill="#84cc16" opacity="0" />
      <text data-k="chainT" x="450" y="524" textAnchor="middle" className="a-mono" opacity="0">
        CADENA DE ZYRCLE
      </text>
      <g data-k="hash" opacity="0" transform="translate(200 398)">
        <rect x="-72" y="-16" width="144" height="32" rx="16" fill="#1e4d22" />
        <text y="5" textAnchor="middle" className="a-hash">0x7f3a…c91e</text>
      </g>
    </svg>
  );
}
