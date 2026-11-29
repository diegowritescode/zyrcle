// Everything below the 3D story, told with one shape: the ring of Zyrcle's mark, which splits the
// sale, carries the people in the cycle, seals the certificate, keeps the timeline and closes into
// the mark for the call for a pilot. The scenes are transparent and this wrapper paints the background, blending from one
// scene's colour to the next as the visitor scrolls, so a scene change is a change of light, not
// an edge.
import { motion, transform, useScroll, useTransform } from "framer-motion";
import { useLayoutEffect, useRef } from "react";
import { Co2Bars, Verificable } from "./Verificable";
import { Estado } from "./Estado";
import { ParaQuien } from "./ParaQuien";
import { Piloto } from "./Piloto";
import { Reparto } from "./Reparto";
import "./cycle.css";

const FIXED: Record<string, string> = { forest: "#17301f" };

export function Cycle() {
  const ref = useRef<HTMLDivElement>(null);
  const stops = useRef<{ y: number[]; c: string[] }>({ y: [0, 1], c: ["#eef2e6", "#eef2e6"] });
  const { scrollY } = useScroll();
  const background = useTransform(scrollY, (y) => transform(y, stops.current.y, stops.current.c));

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const measure = () => {
      const sage = getComputedStyle(root).getPropertyValue("--bg").trim() || "#eef2e6";
      const vh = window.innerHeight;
      const y: number[] = [];
      const c: string[] = [];
      root.querySelectorAll<HTMLElement>("[data-tone]").forEach((el) => {
        const top = el.getBoundingClientRect().top + window.scrollY;
        const color = FIXED[el.dataset.tone ?? ""] ?? sage;
        const a = top - vh * 0.45;
        const b = Math.max(a + 1, top + el.offsetHeight - vh * 0.55);
        if (y.length && a <= y[y.length - 1]) y[y.length - 1] = a - 1;
        y.push(a, b);
        c.push(color, color);
      });
      if (y.length) stops.current = { y, c };
      background.set(transform(window.scrollY, stops.current.y, stops.current.c));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    const scheme = window.matchMedia?.("(prefers-color-scheme: dark)");
    scheme?.addEventListener?.("change", measure);
    return () => {
      ro.disconnect();
      scheme?.removeEventListener?.("change", measure);
    };
  }, [background]);

  return (
    <motion.div className="cycle" ref={ref} style={{ backgroundColor: background }}>
      <Reparto />
      <ParaQuien />
      <Verificable />
      <Co2Bars />
      <Estado />
      <Piloto />
    </motion.div>
  );
}
