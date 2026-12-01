/**
 * Paying part of a charge in ZYR (docs/adr/0052). When the balance does not cover the price, the
 * participant pays what it covers and the rest to the store outside Zyrcle, in cash or Nequi.
 * 1 ZYR = 1 peso. Plain logic, tested in payPlan.test.ts.
 */
import { pesos, type Payment } from "@zyrcle/client";

export type PayPlan =
  /** The balance covers it, or is not known yet: pay the whole charge, as always. */
  | { kind: "full"; pay: number; rest: 0 }
  /** Pay `pay` in ZYR; `rest` goes to the store in cash or Nequi. */
  | { kind: "part"; pay: number; rest: number }
  /** Not even a peso of balance: nothing to pay in ZYR. */
  | { kind: "none"; pay: 0; rest: number };

/** What to pay in ZYR: min(balance, total), in whole pesos (the API takes whole pesos). */
export function payPlan(balance: number | null, total: number): PayPlan {
  if (balance === null) return { kind: "full", pay: total, rest: 0 };
  const covered = Math.floor(Math.max(0, balance));
  if (covered >= total) return { kind: "full", pay: total, rest: 0 };
  if (covered < 1) return { kind: "none", pay: 0, rest: total };
  return { kind: "part", pay: covered, rest: total - covered };
}

/** The charge's price. An API from before docs/adr/0052 sends no `total_cop`: then it is the amount. */
export function chargeTotal(p: Pick<Payment, "amount_cop" | "total_cop">): number {
  return p.total_cop ?? p.amount_cop;
}

/** What the payer pays the store outside Zyrcle. */
export function chargeRest(p: Pick<Payment, "amount_cop" | "total_cop" | "rest_cop">): number {
  return p.rest_cop ?? chargeTotal(p) - p.amount_cop;
}

/** The merchant's line for a charge paid partly in pesos; null when it was paid in full in ZYR. */
export function restLine(p: Pick<Payment, "status" | "amount_cop" | "total_cop" | "rest_cop">): string | null {
  const rest = chargeRest(p);
  if (p.status !== "paid" || rest <= 0) return null;
  return `Recibiste ${pesos(p.amount_cop)} en ZYR · cobra ${pesos(rest)} en efectivo o Nequi`;
}
