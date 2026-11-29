// Scroll-told sections: the text steps scroll on one side while an illustration stays pinned on
// the other and changes with them. On phones the illustration pins to the top and the steps pass
// underneath it.
import { useRef, useState, type ComponentType, type ReactNode } from "react";
import { reducedMotion, useScroll } from "./scroll";
import { Reveal, Words } from "./Words";

export type ArtProps = { register: (fn: (p: number) => void) => void; active: number };
export type Step = { title: string; tag?: string; body: ReactNode };

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function Scrolly({
  id,
  eyebrow,
  title,
  lede,
  steps,
  Art,
  alt,
  after,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lede: ReactNode;
  steps: Step[];
  Art: ComponentType<ArtProps>;
  alt?: boolean;
  after?: ReactNode;
}) {
  const body = useRef<HTMLDivElement>(null);
  const update = useRef<((p: number) => void) | null>(null);
  const current = useRef(-1);
  const [active, setActive] = useState(0);

  useScroll(body, (_r, vh) => {
    const els = body.current?.querySelectorAll<HTMLElement>(".sstep");
    if (!els?.length) return;
    const line = vh * (window.innerWidth < 900 ? 0.8 : 0.58);
    let i = 0;
    let local = 0;
    els.forEach((el, k) => {
      const b = el.getBoundingClientRect();
      if (b.top < line) {
        i = k;
        local = clamp01((line - b.top) / b.height);
      }
    });
    let p = (i + local) / els.length;
    if (reducedMotion()) p = (i + 0.999) / els.length;
    if (i !== current.current) {
      current.current = i;
      setActive(i);
    }
    update.current?.(p);
  });

  return (
    <section className={`band scrolly${alt ? " alt" : ""}`} id={id}>
      <div className="wrap">
        <Reveal className="lede narrow">
          <p className="eyebrow">{eyebrow}</p>
          <Words text={title} />
          <div className="lede-text">{lede}</div>
        </Reveal>
      </div>
      <div className="wrap scrolly-body" ref={body}>
        <div className="scrolly-steps">
          {steps.map((s, i) => (
            <article key={s.title} className={`sstep${i === active ? " on" : ""}${i < active ? " past" : ""}`}>
              <p className="sstep-num num">
                {String(i + 1).padStart(2, "0")} <span>/ {String(steps.length).padStart(2, "0")}</span>
              </p>
              <h3>{s.title}</h3>
              {s.tag ? <p className="sstep-tag">{s.tag}</p> : null}
              <div className="sstep-body">{s.body}</div>
            </article>
          ))}
        </div>
        <div className="scrolly-figure" aria-hidden="true">
          <div className="scrolly-sticky">
            <div className="stage">
              <Art register={(fn) => (update.current = fn)} active={active} />
            </div>
          </div>
        </div>
      </div>
      {after}
    </section>
  );
}
