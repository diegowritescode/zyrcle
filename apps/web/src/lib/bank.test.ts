import { describe, expect, it } from "vitest";
import { bankBody, bankProblems, emptyBank, maskedAccount } from "./bank";

const filled = { ...emptyBank("NIT"), bank: " Bancolombia ", number: "123-456 789-01", holder_name: "Universidad  de Prueba", holder_id: "890.123.456-7" };

describe("a bank account as typed (docs/adr/0052)", () => {
    it("names each empty field in words", () => {
        const p = bankProblems(emptyBank());
        expect(Object.keys(p).sort()).toEqual(["bank", "holder_id", "holder_name", "number"]);
        expect(p.number).toContain("número de cuenta");
    });

    it("accepts numbers written with spaces, dashes and dots, as the API does", () => {
        expect(bankProblems(filled)).toEqual({});
        expect(bankProblems({ ...filled, number: "12-3" }).number).toBeDefined();
    });

    it("sends what the API keeps: digits and letters, single spaces", () => {
        expect(bankBody(filled)).toEqual({
            bank: "Bancolombia",
            account_type: "ahorros",
            number: "12345678901",
            holder_name: "Universidad de Prueba",
            holder_id_type: "NIT",
            holder_id: "8901234567",
        });
        expect(bankBody({ ...filled, holder_id_type: "PP", holder_id: "ab 12345" }).holder_id).toBe("AB12345");
    });

    it("shows which account it is, never the number", () => {
        expect(maskedAccount({ bank: "Davivienda", account_type: "corriente", last4: "0042" })).toBe("Davivienda · Corriente · terminada en 0042");
    });
});
