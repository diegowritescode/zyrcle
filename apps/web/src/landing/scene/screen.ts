// The smart bin's small screen, drawn on a canvas and used as a texture. It only redraws when
// what it shows changes (idle, weighing, verified, paid), never every frame.
import QRCode from "qrcode";
import { CanvasTexture, SRGBColorSpace } from "three";
import { Z_DOT, Z_PATH, Z_STROKE } from "@/lib/brand";

const W = 360;
const H = 480;
const CONTAINER_URL = "https://zyrcle.deviego.xyz/container/ctr-0001";

export type ScreenState = { grams: number; verified: boolean; paid: boolean };

export function makeScreen() {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;

  const qr = QRCode.create(CONTAINER_URL, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const isDark = (r: number, c: number) => !!qr.modules.get(r, c);

  let lastKey = "";
  const font = (w: string, s: number) => `${w} ${s}px "Instrument Sans Variable", "Instrument Sans", "Helvetica Neue", Arial, sans-serif`;

  function draw(s: ScreenState) {
    const key = `${s.grams}|${s.verified}|${s.paid}`;
    if (key === lastKey) return;
    lastKey = key;
    ctx.fillStyle = "#0f1d15";
    ctx.fillRect(0, 0, W, H);

    // Header: the Zyrcle mark
    ctx.save();
    ctx.translate(18, 22);
    ctx.scale(0.5, 0.5);
    ctx.strokeStyle = "#e9f1e4";
    ctx.lineWidth = Z_STROKE + 1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke(new Path2D(Z_PATH));
    ctx.fillStyle = "#84cc16";
    ctx.beginPath();
    ctx.arc(Z_DOT.x, Z_DOT.y, Z_DOT.r + 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#e9f1e4";
    ctx.font = font("600", 22);
    ctx.fillText("zyrcle", 54, 46);
    ctx.fillStyle = "#8fa797";
    ctx.font = font("500", 16);
    ctx.textAlign = "right";
    ctx.fillText("ctr-0001 · Plásticos", W - 22, 45);
    ctx.textAlign = "left";

    if (s.grams === 0 && !s.verified) {
      // QR to open a session with the app.
      const size = 220;
      const cell = Math.floor(size / (n + 4));
      const side = cell * (n + 4);
      const x0 = (W - side) / 2;
      const y0 = 84;
      ctx.fillStyle = "#f4f7f1";
      ctx.fillRect(x0, y0, side, side);
      ctx.fillStyle = "#0f1d15";
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
          if (isDark(r, c)) ctx.fillRect(x0 + (c + 2) * cell, y0 + (r + 2) * cell, cell, cell);
      ctx.fillStyle = "#e9f1e4";
      ctx.font = font("600", 26);
      ctx.textAlign = "center";
      ctx.fillText("Escanea para depositar", W / 2, y0 + side + 52);
      ctx.fillStyle = "#8fa797";
      ctx.font = font("500", 18);
      ctx.fillText("PET · HDPE", W / 2, y0 + side + 84);
      ctx.textAlign = "left";
    } else {
      ctx.fillStyle = "#8fa797";
      ctx.font = font("500", 18);
      ctx.fillText("Peso en la báscula", 26, 112);
      ctx.fillStyle = "#f4f7f1";
      ctx.font = font("700", 92);
      ctx.fillText(String(s.grams), 24, 206);
      const gw = ctx.measureText(String(s.grams)).width;
      ctx.font = font("600", 40);
      ctx.fillStyle = "#cfe3c4";
      ctx.fillText("g", 34 + gw, 206);

      // Scale bar
      ctx.fillStyle = "#24382c";
      ctx.fillRect(26, 232, W - 52, 10);
      ctx.fillStyle = "#84cc16";
      ctx.fillRect(26, 232, (W - 52) * Math.min(1, s.grams / 25), 10);

      if (s.verified) {
        ctx.fillStyle = "#10b981";
        ctx.beginPath();
        ctx.arc(44, 298, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#0f1d15";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(35, 299);
        ctx.lineTo(42, 306);
        ctx.lineTo(54, 290);
        ctx.stroke();
        ctx.fillStyle = "#e9f1e4";
        ctx.font = font("600", 24);
        ctx.fillText("PET verificado", 74, 307);
        ctx.fillStyle = "#8fa797";
        ctx.font = font("500", 16);
        ctx.fillText("báscula · metal · cámara", 74, 332);
      }
      if (s.paid) {
        ctx.fillStyle = "#1b2f22";
        roundRect(ctx, 22, 366, W - 44, 84, 14);
        ctx.fill();
        ctx.fillStyle = "#8fa797";
        ctx.font = font("500", 16);
        ctx.fillText("Anticipo enviado a tu app", 42, 398);
        ctx.fillStyle = "#a3e635";
        ctx.font = font("700", 34);
        ctx.fillText("+ $12", 42, 436);
      }
    }
    texture.needsUpdate = true;
  }

  draw({ grams: 0, verified: false, paid: false });
  return { texture, draw };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
