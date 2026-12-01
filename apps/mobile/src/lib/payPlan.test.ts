/** Paying part of a charge in ZYR and the rest in cash or Nequi (docs/adr/0052). */
import { pesos, type Payment } from "@zyrcle/client";
import { describe, expect, it } from "vitest";
import { chargeRest, chargeTotal, payPlan, restLine } from "./payPlan";

describe("payPlan", () => {
  it("pays the whole charge when the balance covers it", () => {
    expect(payPlan(10_000, 8_000)).toEqual({ kind: "full", pay: 8_000, rest: 0 });
    expect(payPlan(8_000, 8_000)).toEqual({ kind: "full", pay: 8_000, rest: 0 });
  });

  it("pays what the balance covers, and the rest outside Zyrcle", () => {
    expect(payPlan(3_000, 8_000)).toEqual({ kind: "part", pay: 3_000, rest: 5_000 });
    expect(payPlan(1, 8_000)).toEqual({ kind: "part", pay: 1, rest: 7_999 });
  });

  it("pays whole pesos: a fraction of a peso stays in the account", () => {
    expect(payPlan(2_999.75, 8_000)).toEqual({ kind: "part", pay: 2_999, rest: 5_001 });
    // 7.999,9 does not cover 8.000.
    expect(payPlan(7_999.9, 8_000)).toEqual({ kind: "part", pay: 7_999, rest: 1 });
  });

  it("has nothing to pay in ZYR below one peso", () => {
    expect(payPlan(0, 8_000)).toEqual({ kind: "none", pay: 0, rest: 8_000 });
    expect(payPlan(0.4, 8_000)).toEqual({ kind: "none", pay: 0, rest: 8_000 });
    expect(payPlan(-5, 8_000)).toEqual({ kind: "none", pay: 0, rest: 8_000 });
  });

  it("offers the whole charge while the balance is unknown, as before", () => {
    expect(payPlan(null, 8_000)).toEqual({ kind: "full", pay: 8_000, rest: 0 });
  });

  it("pay + rest is always the price", () => {
    for (const balance of [0, 0.5, 1, 1234.5, 7_999, 8_000, 9_000]) {
      const plan = payPlan(balance, 8_000);
      expect(plan.pay + plan.rest).toBe(8_000);
      expect(plan.pay).toBeLessThanOrEqual(Math.max(0, balance));
    }
  });
});

const charge = (over: Partial<Payment>): Payment => ({
  id: "p1",
  qr: "zyrcle:pay:p1",
  merchant: "Café del bloque 7",
  amount_cop: 8_000,
  total_cop: 8_000,
  rest_cop: 0,
  concept: "Almuerzo",
  status: "open",
  tx_hash: null,
  expires_at: "2026-11-30T12:10:00Z",
  paid_at: null,
  created_at: "2026-11-30T12:00:00Z",
  ...over,
});

describe("charges paid in part", () => {
  it("reads the price and the rest from the API", () => {
    const p = charge({ status: "paid", amount_cop: 3_000, total_cop: 8_000, rest_cop: 5_000 });
    expect(chargeTotal(p)).toBe(8_000);
    expect(chargeRest(p)).toBe(5_000);
  });

  it("an API from before ADR 0052 sends neither: the price is the amount", () => {
    const old = { ...charge({}), total_cop: undefined, rest_cop: undefined } as unknown as Payment;
    expect(chargeTotal(old)).toBe(8_000);
    expect(chargeRest(old)).toBe(0);
  });

  it("tells the merchant what came in ZYR and what to collect", () => {
    const p = charge({ status: "paid", amount_cop: 3_000, total_cop: 8_000, rest_cop: 5_000 });
    expect(restLine(p)).toBe(`Recibiste ${pesos(3_000)} en ZYR · cobra ${pesos(5_000)} en efectivo o Nequi`);
  });

  it("says nothing for a charge paid in full, or not paid yet", () => {
    expect(restLine(charge({ status: "paid" }))).toBeNull();
    expect(restLine(charge({ status: "paying", amount_cop: 3_000, rest_cop: 5_000 }))).toBeNull();
  });
});
