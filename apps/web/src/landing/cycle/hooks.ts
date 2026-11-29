// Hooks and the scene context shared by the scenes below the 3D story.
import { motionValue, useMotionValueEvent, useTransform, type MotionValue } from "framer-motion";
import { createContext, useContext, useLayoutEffect, useRef, useState, type RefObject } from "react";

export type Tone = "sage" | "forest";

export type SceneCtx = { progress: MotionValue<number>; enter: MotionValue<number>; reduced: boolean };
export const Ctx = createContext<SceneCtx | null>(null);
export const useScene = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useScene outside a Scene");
  return c;
};

/** A progress value that is always finished: what reduced motion shows. */
export const DONE = motionValue(1);

/** The size of an element, kept current. */
export function useBox<T extends HTMLElement | SVGElement>(): [RefObject<T>, { w: number; h: number }] {
  const ref = useRef<T>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      setBox((b) => (Math.abs(b.w - r.width) < 1 && Math.abs(b.h - r.height) < 1 ? b : { w: r.width, h: r.height }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box];
}

/** Which step a progress value is in, given where each step after the first begins. */
export function useStep(p: MotionValue<number>, cuts: number[]) {
  const pick = (v: number) => cuts.filter((c) => v >= c).length;
  const [step, setStep] = useState(() => pick(p.get()));
  useMotionValueEvent(p, "change", (v) => {
    const s = pick(v);
    setStep((old) => (old === s ? old : s));
  });
  return step;
}

/** 0 to 1 as p goes from a to b. */
export function useSeg(p: MotionValue<number>, a: number, b: number) {
  return useTransform(p, [a, b], [0, 1], { clamp: true });
}

/** True below the width where scenes stack their text over the drawing. */
export function useNarrow(w: number) {
  return w > 0 && w < 860;
}
