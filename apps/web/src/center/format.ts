import type { CenterPurchase } from "@/console/api";

/** Kilograms as typed in Colombia ("12,5" or "12.5") to whole grams; NaN when it is not a number. */
export function kgToGrams(text: string): number {
    const trimmed = text.trim();
    const value = Number(trimmed.replace(",", "."));
    return trimmed === "" || !Number.isFinite(value) ? Number.NaN : Math.round(value * 1000);
}

/** Where a purchase is, in the center's words (docs/adr/0048). */
export const STAGE: Record<CenterPurchase["stage"], { label: string; className: string }> = {
    draft: { label: "Zyrcle la está revisando", className: "bg-amber-100 text-amber-800" },
    rejected: { label: "Devuelta", className: "bg-red-100 text-red-800" },
    accepted: { label: "Aceptada, falta el pago en el banco", className: "bg-eco-emerald/15 text-eco-forest" },
    paid: { label: "Pagada", className: "bg-eco-emerald text-white" },
};
