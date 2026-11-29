// The pieces every scene below the 3D story is built from. A Scene pins its stage to the screen
// while its section scrolls past and hands its children one progress value, 0 to 1. The ring, its
// arcs and the numbers read that value, so the drawing moves only when the visitor scrolls and runs
// backwards when they scroll back up. With reduced motion every scene shows its finished state.
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { Fragment, useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { Ctx, DONE, useScene, useSeg, type SceneCtx, type Tone } from "./hooks";

/** A section `length` screens tall whose stage stays on screen while it scrolls past. */
export function Scene({
  id,
  length,
  tone,
  label,
  className,
  children,
}: {
  id: string;
  length: number;
  tone: Tone;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const reduced = !!useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const { scrollYProgress: approach } = useScroll({ target: ref, offset: ["start end", "start start"] });
  // Through a function, so Framer computes these in JavaScript: it would otherwise hand opacity and
  // transforms to the browser's scroll timeline, which measures a pinned section differently.
  const progress = useTransform(scrollYProgress, (v) => v);
  const enter = useTransform(approach, (v) => v);
  const value = useMemo(
    () => ({ progress: reduced ? DONE : progress, enter: reduced ? DONE : enter, reduced }),
    [reduced, progress, enter],
  );
  return (
    <section
      id={id}
      ref={ref}
      data-tone={tone}
      aria-label={label}
      className={`rs tone-${tone}${reduced ? " still" : ""}${className ? ` ${className}` : ""}`}
      style={{ "--len": length } as CSSProperties}
    >
      <div className="rs-pin">
        <Ctx.Provider value={value}>{children}</Ctx.Provider>
      </div>
    </section>
  );
}

/** Scene context for a section that is not pinned and computes its own progress. */
export function ProvideScene({ progress, enter, reduced, children }: SceneCtx & { children: ReactNode }) {
  const value = useMemo(
    () => ({ progress: reduced ? DONE : progress, enter: reduced ? DONE : enter, reduced }),
    [progress, enter, reduced],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** A number that follows a motion value without re-rendering React. */
export function Count({ value, format, className }: { value: MotionValue<number>; format: (n: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const write = (v: number) => {
    if (ref.current) ref.current.textContent = format(v);
  };
  useMotionValueEvent(value, "change", write);
  useEffect(() => write(value.get()));
  return <span ref={ref} className={className} />;
}

/** A stroke that draws itself between a and b. */
export function Grow({
  d,
  p,
  a,
  b,
  className,
  width,
  dash,
}: {
  d: string;
  p: MotionValue<number>;
  a: number;
  b: number;
  className?: string;
  width?: number;
  dash?: boolean;
}) {
  const len = useSeg(p, a, b);
  const vis = useTransform(len, (v) => (v > 0.002 ? 1 : 0));
  return (
    <motion.path
      d={d}
      className={className}
      fill="none"
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={dash ? "2 7" : undefined}
      style={dash ? { opacity: vis } : { pathLength: len, opacity: vis }}
    />
  );
}

/** A heading whose words rise into place as its scene scrolls in. *Words* are set in the accent. */
export function Title({ text, as: Tag = "h2", className }: { text: string; as?: "h2" | "h3"; className?: string }) {
  const { enter, reduced } = useScene();
  const words = useMemo(() => {
    let on = false;
    return text.split(" ").map((raw) => {
      let w = raw;
      let accent = on;
      if (w.startsWith("*")) {
        w = w.slice(1);
        accent = on = true;
      }
      if (w.endsWith("*")) {
        w = w.slice(0, -1);
        on = false;
      }
      return { w, accent };
    });
  }, [text]);
  return (
    <Tag className={`rs-title${className ? ` ${className}` : ""}`} aria-label={text.replace(/\*/g, "")}>
      {words.map((t, j) => (
        <Fragment key={j}>
          <Word i={j} n={words.length} p={enter} still={reduced} accent={t.accent}>
            {t.w}
          </Word>
          {j < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </Tag>
  );
}

function Word({ i, n, p, still, accent, children }: { i: number; n: number; p: MotionValue<number>; still: boolean; accent: boolean; children: ReactNode }) {
  const a = 0.35 + (i / n) * 0.4;
  const t = useTransform(p, [a, a + 0.25], [0, 1], { clamp: true });
  const y = useTransform(t, [0, 1], ["0.55em", "0em"]);
  return (
    <motion.span aria-hidden="true" className={accent ? "w accent" : "w"} style={still ? undefined : { opacity: t, y }}>
      {children}
    </motion.span>
  );
}

export type Step = { title: string; tag: ReactNode; body: ReactNode };

/** The scene's steps: the current one is on stage, and all of them stay readable to screen readers. */
export function Steps({ steps, step, className }: { steps: Step[]; step: number; className?: string }) {
  const { reduced } = useScene();
  if (reduced) {
    return (
      <ol className={`rs-steps all${className ? ` ${className}` : ""}`}>
        {steps.map((s, i) => (
          <li key={i} className="rs-step">
            <StepBody s={s} i={i} n={steps.length} />
          </li>
        ))}
      </ol>
    );
  }
  return (
    <div className={`rs-steps${className ? ` ${className}` : ""}`}>
      <ol className="sr-only">
        {steps.map((s, i) => (
          <li key={i}>
            {s.title}. {s.body}
          </li>
        ))}
      </ol>
      <div className="rs-dots" aria-hidden="true">
        {steps.map((_, i) => (
          <span key={i} className={i === step ? "on" : i < step ? "past" : undefined} />
        ))}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          className="rs-step"
          aria-hidden="true"
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] } }}
          exit={{ opacity: 0, y: -16, transition: { duration: 0.18, ease: "easeIn" } }}
        >
          <StepBody s={steps[step]} i={step} n={steps.length} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function StepBody({ s, i, n }: { s: Step; i: number; n: number }) {
  return (
    <>
      <span className="rs-count">
        {String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
      </span>
      <h3>{s.title}</h3>
      <p className="rs-tag">{s.tag}</p>
      <div className="rs-body">{s.body}</div>
    </>
  );
}

