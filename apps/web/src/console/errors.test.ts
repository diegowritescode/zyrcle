import { describe, expect, it } from "vitest";
import { NO_BANK_KEY } from "@/lib/bank";
import { OperatorApiError } from "./api";
import { consoleErrorText } from "./errors";

const err = (status: number, detail: string, code?: string) => new OperatorApiError(status, detail, code);

describe("what the console says when the API refuses (docs/adr/0052)", () => {
    it("says the server has no bank key in the words the operator needs", () => {
        expect(consoleErrorText(err(503, "the bank key is not configured", "unavailable"), { bank: true })).toBe(NO_BANK_KEY);
        expect(consoleErrorText(err(503, "the bank key is not configured", "unavailable"))).toContain("no se puede aprobar");
        expect(consoleErrorText(err(503, "this bank account does not open with this key and owner", "unavailable"), { bank: true })).toContain("no abre");
    });

    it("translates the refusals of approvals and payouts", () => {
        expect(consoleErrorText(err(409, "this request is approved", "conflict"))).toContain("ya revisó");
        expect(consoleErrorText(err(409, "a payout to this institution is pending", "conflict"))).toContain("pago pendiente");
        expect(consoleErrorText(err(503, "paying institutions needs the custody key", "unavailable"))).toContain("llave de custodia");
        expect(consoleErrorText(err(409, "the Treasury refused: insufficient backing", "conflict"))).toBe("La Tesorería rechazó la operación: insufficient backing");
    });

    it("keeps the API's words for anything else, and the connection message as is", () => {
        expect(consoleErrorText(err(500, "boom"))).toBe("boom");
        expect(consoleErrorText(err(0, "No hay conexión con el servidor de Zyrcle."))).toContain("No hay conexión");
        expect(consoleErrorText(new Error("plain"))).toBe("plain");
    });

    it("reads the API's own code before its words", () => {
        expect(consoleErrorText(err(409, "anything at all", "payout_pending"))).toMatch(/pago pendiente/);
        expect(consoleErrorText(err(409, "anything at all", "request_reviewed"))).toMatch(/ya revisó/);
        expect(consoleErrorText(err(503, "the bank key is not configured", "no_bank_key"), { bank: true })).toBe(NO_BANK_KEY);
        expect(consoleErrorText(err(409, "the Treasury refused: NotPending", "treasury_refused"))).toBe(
            "La Tesorería rechazó la operación: NotPending",
        );
    });
});
