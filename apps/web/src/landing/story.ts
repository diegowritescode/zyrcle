// The story clock. Scroll position inside the story section becomes `t`, a number from 0 to 5:
// block 0 is the hero, blocks 1 to 4 are the four moments, and t = i + how far block i has
// travelled past the middle of the screen. The 3D scene and the HTML overlays all read the same t,
// so they can never drift apart. Rendering is on demand: nothing draws while t stands still.
import Lenis from "lenis";

type Listener = (t: number) => void;

const reducedQuery =
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

export const story = {
  target: 0.5,
  t: 0.5,
  reduced: reducedQuery?.matches ?? false,
  listeners: new Set<Listener>(),
  invalidate: (() => {}) as () => void,
};

// With reduced motion every block shows one finished still instead of an animation.
const STILLS = [0.5, 1.82, 2.86, 3.62, 4.98];

let blocks: HTMLElement[] = [];
let lenis: Lenis | null = null;
let running = false;
let last = 0;

function measure(): number {
  if (!blocks.length) return story.target;
  const vh = window.innerHeight;
  const y = window.scrollY + vh * 0.5;
  const first = blocks[0].getBoundingClientRect().top + window.scrollY;
  if (y <= first) return 0;
  for (let i = 0; i < blocks.length; i++) {
    const r = blocks[i].getBoundingClientRect();
    const top = r.top + window.scrollY;
    if (y < top + r.height) {
      const local = Math.min(1, Math.max(0, (y - top) / r.height));
      if (story.reduced) return STILLS[i] ?? i + 0.5;
      return i + local;
    }
  }
  return blocks.length;
}

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  const diff = story.target - story.t;
  if (story.reduced || Math.abs(diff) < 0.0005) story.t = story.target;
  else story.t += diff * (1 - Math.exp(-dt * 9));
  story.listeners.forEach((l) => l(story.t));
  story.invalidate();
  if (story.t !== story.target) requestAnimationFrame(frame);
  else running = false;
}

function kick() {
  story.target = measure();
  if (!running) {
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
}

export function startStory(root: HTMLElement) {
  blocks = Array.from(root.querySelectorAll<HTMLElement>("[data-block]"));
  if (!story.reduced) {
    lenis = new Lenis({ autoRaf: true, lerp: 0.11, anchors: true });
    lenis.on("scroll", kick);
  }
  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", kick);
  reducedQuery?.addEventListener?.("change", (e) => {
    story.reduced = e.matches;
    kick();
  });
  story.target = story.t = measure();
  kick();
  return () => {
    lenis?.destroy();
    window.removeEventListener("scroll", kick);
    window.removeEventListener("resize", kick);
  };
}

export function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { offset: 0, duration: 1.4 });
  else el.scrollIntoView({ behavior: story.reduced ? "auto" : "smooth" });
}

export function onStory(l: Listener) {
  story.listeners.add(l);
  l(story.t);
  return () => {
    story.listeners.delete(l);
  };
}

// Timeline helpers shared by the scene and the overlays.
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const ease = (t: number, a: number, b: number) => smooth(seg(t, a, b));
export const backOut = (x: number) => {
  const c = 1.5;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};
