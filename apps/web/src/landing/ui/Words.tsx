// Headings that assemble word by word as they scroll in. Words between *asterisks* are set in the
// italic serif accent. The reveal reads --p from the nearest parent that sets it; without one the
// heading is simply fully visible.
import { Fragment, useRef, type CSSProperties, type ReactNode } from "react";
import { useReveal } from "./scroll";

function parse(text: string) {
  let accent = false;
  return text.split(" ").map((raw) => {
    let w = raw;
    let on = accent;
    if (w.startsWith("*")) {
      w = w.slice(1);
      on = true;
      accent = true;
    }
    if (w.endsWith("*")) {
      w = w.slice(0, -1);
      accent = false;
    }
    return { w, accent: on };
  });
}

export function Words({ text, as: Tag = "h2", className }: { text: string; as?: "h1" | "h2" | "h3"; className?: string }) {
  const words = parse(text);
  return (
    <Tag className={`words${className ? ` ${className}` : ""}`} style={{ "--n": words.length } as CSSProperties} aria-label={text.replace(/\*/g, "")}>
      {words.map((t, j) => (
        <Fragment key={j}>
          <span className={t.accent ? "w accent" : "w"} style={{ "--j": j } as CSSProperties} aria-hidden="true">
            {t.w}
          </span>
          {j < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </Tag>
  );
}

/** A block that fades and rises into place as it scrolls in, and drives the Words inside it. */
export function Reveal({ children, className, span }: { children: ReactNode; className?: string; span?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useReveal(ref, span);
  return (
    <div ref={ref} className={`reveal${className ? ` ${className}` : ""}`}>
      {children}
    </div>
  );
}
