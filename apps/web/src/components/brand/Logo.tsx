// The Zyrcle mark and logo (ADR 0049): a Z drawn as a circle cut by a diagonal, with the lime dot
// that closes the cycle. The word is set in Bricolage Grotesque, the platform's display face.
import { LIME, Z_DOT, Z_PATH, Z_STROKE } from "@/lib/brand";
import { cn } from "@/lib/utils";

export function BrandMark({ className, color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d={Z_PATH} fill="none" stroke={color} strokeWidth={Z_STROKE} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={Z_DOT.x} cy={Z_DOT.y} r={Z_DOT.r} fill={LIME} />
    </svg>
  );
}

export function BrandLogo({
  className,
  size = "md",
  tone = "dark",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
  /** "light" for dark backgrounds. */
  tone?: "dark" | "light";
}) {
  const mark = size === "lg" ? "h-11 w-11" : size === "sm" ? "h-7 w-7" : "h-9 w-9";
  const text = size === "lg" ? "text-3xl" : size === "sm" ? "text-lg" : "text-2xl";
  const light = tone === "light";
  return (
    <span className={cn("inline-flex items-center gap-2", light ? "text-white" : "text-eco-forest-dark", className)}>
      <BrandMark className={mark} />
      <span className={cn("font-display font-extrabold lowercase tracking-tight leading-none", light ? "text-white" : "text-[#102117]", text)}>
        zyrcle
      </span>
    </span>
  );
}
