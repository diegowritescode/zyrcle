// One scroll listener for every 2D animation below the 3D story. Each registered element gets a
// callback with its box and the viewport height, once per frame while the page moves.
import { useEffect, useRef, type RefObject } from "react";

type Measure = (rect: DOMRect, vh: number) => void;
const items = new Set<{ el: HTMLElement; fn: Measure }>();
let queued = false;

function run() {
  queued = false;
  const vh = window.innerHeight;
  for (const it of items) it.fn(it.el.getBoundingClientRect(), vh);
}

function queue() {
  if (!queued) {
    queued = true;
    requestAnimationFrame(run);
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
}

export const reducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function useScroll(ref: RefObject<HTMLElement | null>, fn: Measure) {
  const saved = useRef(fn);
  saved.current = fn;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const it = { el, fn: (r: DOMRect, vh: number) => saved.current(r, vh) };
    items.add(it);
    queue();
    return () => {
      items.delete(it);
    };
  }, [ref]);
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Writes --p on the element: 0 when its top enters the screen, 1 once it is well inside. */
export function useReveal(ref: RefObject<HTMLElement | null>, span = 0.38) {
  useScroll(ref, (r, vh) => {
    const p = reducedMotion() ? 1 : clamp01((vh * 0.92 - r.top) / (vh * span));
    ref.current?.style.setProperty("--p", p.toFixed(3));
  });
}

/** Writes --p as how far the element has travelled past the middle of the screen. */
export function useSpan(ref: RefObject<HTMLElement | null>, cb?: (p: number) => void) {
  useScroll(ref, (r, vh) => {
    const p = reducedMotion() ? 1 : clamp01((vh * 0.62 - r.top) / r.height);
    ref.current?.style.setProperty("--p", p.toFixed(3));
    cb?.(p);
  });
}
