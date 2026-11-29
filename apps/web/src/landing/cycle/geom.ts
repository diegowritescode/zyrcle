// Geometry for the cycle: points and arcs on a circle. Angles are in degrees, 0 at the top and
// growing clockwise, like a clock, so "the first 65 % of the ring" runs from 0 to 234.
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const rad = (a: number) => ((a - 90) * Math.PI) / 180;
const f = (n: number) => (Math.round(n * 100) / 100).toString();

/** The point at angle `a` on the circle of radius r around (cx, cy). */
export function polar(cx: number, cy: number, r: number, a: number): [number, number] {
  return [cx + r * Math.cos(rad(a)), cy + r * Math.sin(rad(a))];
}

/** An arc from angle a0 to a1, drawn clockwise. A full turn is drawn as two halves. */
export function arc(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const [x0, y0] = polar(cx, cy, r, a0);
  if (a1 - a0 >= 359.99) {
    const [xm, ym] = polar(cx, cy, r, a0 + 180);
    return `M${f(x0)} ${f(y0)}A${f(r)} ${f(r)} 0 1 1 ${f(xm)} ${f(ym)}A${f(r)} ${f(r)} 0 1 1 ${f(x0)} ${f(y0)}`;
  }
  const [x1, y1] = polar(cx, cy, r, a1);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${f(x0)} ${f(y0)}A${f(r)} ${f(r)} 0 ${large} 1 ${f(x1)} ${f(y1)}`;
}

export const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-CO")}`;
