// Shared low-poly building blocks: chamfered boxes, flat-shaded materials, small canvas textures.
import {
  BufferGeometry,
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  LatheGeometry,
  MeshStandardMaterial,
  RepeatWrapping,
  Shape,
  SRGBColorSpace,
  Vector2,
} from "three";

const mats = new Map<string, MeshStandardMaterial>();

export function mat(color: string, opts: { rough?: number; metal?: number; opacity?: number; emissive?: string } = {}) {
  const key = `${color}|${opts.rough ?? 0.92}|${opts.metal ?? 0}|${opts.opacity ?? 1}|${opts.emissive ?? ""}`;
  let m = mats.get(key);
  if (!m) {
    m = new MeshStandardMaterial({
      color: new Color(color),
      roughness: opts.rough ?? 0.92,
      metalness: opts.metal ?? 0,
      flatShading: true,
      transparent: (opts.opacity ?? 1) < 1,
      opacity: opts.opacity ?? 1,
      emissive: opts.emissive ? new Color(opts.emissive) : new Color("#000000"),
    });
    mats.set(key, m);
  }
  return m;
}

const boxes = new Map<string, BufferGeometry>();

/** A box with chamfered vertical edges, centered on the origin. */
export function chamferBox(w: number, h: number, d: number, r = 0.04) {
  const key = `${w}|${h}|${d}|${r}`;
  const g = boxes.get(key);
  if (g) return g;
  const s = new Shape();
  const x = w / 2 - r;
  const z = d / 2 - r;
  s.moveTo(-x, -d / 2);
  s.lineTo(x, -d / 2);
  s.lineTo(w / 2, -z);
  s.lineTo(w / 2, z);
  s.lineTo(x, d / 2);
  s.lineTo(-x, d / 2);
  s.lineTo(-w / 2, z);
  s.lineTo(-w / 2, -z);
  s.closePath();
  const e = new ExtrudeGeometry(s, { depth: h - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: 0, bevelSegments: 1 });
  e.rotateX(-Math.PI / 2);
  e.translate(0, -(h - 2 * r) / 2, 0);
  e.computeVertexNormals();
  boxes.set(key, e);
  return e;
}

/** A plastic bottle turned on a lathe, about 24 cm tall, base at y = 0. */
export function bottleGeometry() {
  const p = [
    [0.0, 0.0], [0.032, 0.0], [0.036, 0.012], [0.036, 0.15], [0.03, 0.18],
    [0.016, 0.205], [0.013, 0.215], [0.013, 0.228], [0.0, 0.228],
  ].map(([x, y]) => new Vector2(x, y));
  return new LatheGeometry(p, 8);
}

export function capGeometry() {
  const p = [[0, 0], [0.015, 0], [0.015, 0.016], [0, 0.016]].map(([x, y]) => new Vector2(x, y));
  return new LatheGeometry(p, 8);
}

/** Plaza paving: soft joints on a light stone, tiled. */
export function pavingTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#eceae0";
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "#dcd9cc";
  g.lineWidth = 3;
  g.strokeRect(0, 0, 128, 128);
  g.beginPath();
  g.moveTo(64, 0);
  g.lineTo(64, 128);
  g.stroke();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** A material sticker for a bin's front: pictogram and name. */
export function stickerTexture(kind: "plastic" | "can" | "paper", label: string, color: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 160);
  g.fillStyle = "#ffffff";
  g.strokeStyle = "#ffffff";
  g.lineWidth = 7;
  g.lineJoin = "round";
  const cx = 128;
  if (kind === "plastic") {
    g.beginPath();
    g.moveTo(cx - 12, 22); g.lineTo(cx + 12, 22); g.lineTo(cx + 12, 34); g.lineTo(cx + 22, 50);
    g.lineTo(cx + 22, 100); g.lineTo(cx - 22, 100); g.lineTo(cx - 22, 50); g.lineTo(cx - 12, 34); g.closePath();
    g.stroke();
  } else if (kind === "can") {
    g.beginPath();
    g.ellipse(cx, 30, 22, 7, 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(cx - 22, 30); g.lineTo(cx - 22, 92); g.moveTo(cx + 22, 30); g.lineTo(cx + 22, 92);
    g.stroke();
    g.beginPath();
    g.ellipse(cx, 92, 22, 7, 0, 0, Math.PI);
    g.stroke();
  } else {
    g.strokeRect(cx - 30, 34, 60, 62);
    g.beginPath();
    g.moveTo(cx - 30, 34); g.lineTo(cx - 18, 20); g.lineTo(cx + 42, 20); g.lineTo(cx + 30, 34);
    g.moveTo(cx + 30, 96); g.lineTo(cx + 42, 82); g.lineTo(cx + 42, 20);
    g.stroke();
  }
  g.font = '600 24px "Instrument Sans Variable", "Instrument Sans", "Helvetica Neue", Arial, sans-serif';
  g.textAlign = "center";
  g.fillText(label.toUpperCase(), cx, 140);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
