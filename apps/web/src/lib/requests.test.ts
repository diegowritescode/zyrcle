import { describe, expect, it } from "vitest";
import { ApiError, TOO_FAST } from "@zyrcle/client";
import { emptyBank } from "./bank";
import {
    centerBody,
    centerProblems,
    emptyCenter,
    emptyInstitution,
    institutionBody,
    institutionProblems,
    invalidFields,
    requestErrorMessage,
    type InstitutionForm,
} from "./requests";

const institution: InstitutionForm = {
    ...emptyInstitution(),
    org_name: "  Institución  Universitaria de Prueba ",
    host_kind: "university",
    name: "Ana Gómez",
    email: " ana@prueba.edu.co ",
    phone: "300.123.4567",
    campuses: "Sede norte\nSede sur",
    bank: { ...emptyBank("NIT"), bank: "Bancolombia", number: "123 456 7890", holder_name: "Universidad de Prueba", holder_id: "890123456-7" },
};

describe("the institutions' request form (docs/adr/0052)", () => {
    it("asks for the name, the kind and the contact", () => {
        const p = institutionProblems(emptyInstitution(), false);
        expect(Object.keys(p).sort()).toEqual(["email", "host_kind", "name", "org_name", "phone"]);
    });

    it("asks for the bank account only for transfers, and only when the server keeps it", () => {
        const noBank = { ...institution, bank: emptyBank("NIT") };
        expect(Object.keys(institutionProblems(noBank, true)).filter((k) => k.startsWith("bank."))).toHaveLength(4);
        expect(institutionProblems(noBank, false)).toEqual({});
        expect(institutionProblems({ ...noBank, payout_mode: "account" }, true)).toEqual({});
    });

    it("sends the bank account only when it is asked for", () => {
        expect(institutionBody(institution, true).bank?.number).toBe("1234567890");
        expect(institutionBody(institution, false).bank).toBeUndefined();
        expect(institutionBody({ ...institution, payout_mode: "account" }, true).bank).toBeUndefined();
    });

    it("cleans what it sends the way the API reads it", () => {
        const body = institutionBody(institution, false);
        expect(body).toMatchObject({ kind: "host", org_name: "Institución Universitaria de Prueba", email: "ana@prueba.edu.co", phone: "300 123 4567", payout_mode: "transfer" });
        expect(body.address).toBeUndefined();
        expect(body.note).toBeUndefined();
        expect(institutionProblems(institution, true)).toEqual({});
    });

    it("refuses a phone with too few digits and a malformed email", () => {
        const p = institutionProblems({ ...institution, phone: "12345", email: "ana@" }, false);
        expect(p.phone).toBeDefined();
        expect(p.email).toBeDefined();
    });
});

describe("the collection centers' request form", () => {
    it("asks for the center's name and the contact; the NIT and the address are optional", () => {
        expect(Object.keys(centerProblems(emptyCenter())).sort()).toEqual(["email", "name", "org_name", "phone"]);
        const body = centerBody({ ...emptyCenter(), org_name: "Reciclajes La 80", name: "Luis", email: "luis@la80.co", phone: "+57 604 444 5555" });
        expect(body).toEqual({ kind: "center", org_name: "Reciclajes La 80", tax_id: undefined, address: undefined, name: "Luis", email: "luis@la80.co", phone: "+57 604 444 5555", note: undefined });
    });
});

describe("what the form says when the API refuses", () => {
    const fastapi = (locs: (string | number)[][]) => JSON.stringify(locs.map((loc) => ({ type: "value_error", loc, msg: "bad" })));

    it("tells a repeated request apart from a broken one", () => {
        expect(requestErrorMessage(new ApiError(409, "that email already has a pending request", "request_pending"), "host")).toContain("solicitud pendiente");
        expect(requestErrorMessage(new ApiError(422, "that is not an email", "invalid_email"), "host")).toContain("correo no parece válido");
        expect(requestErrorMessage(new ApiError(429, TOO_FAST, "rate_limited"), "center")).toBe(TOO_FAST);
        expect(requestErrorMessage(new ApiError(0, "No hay conexión con el servidor de Zyrcle."), "center")).toContain("No hay conexión");
    });

    it("names the fields FastAPI's validation refused", () => {
        const e = new ApiError(422, fastapi([["body", "phone"], ["body", "bank", "number"], ["body", "phone"]]));
        expect(requestErrorMessage(e, "host")).toBe("Revisa el teléfono y el número de cuenta.");
        expect(invalidFields(fastapi([["body", "org_name"]]), "center")).toEqual(["el nombre del centro"]);
        expect(invalidFields("not json", "host")).toEqual([]);
    });

    it("explains the bank account's own refusals", () => {
        expect(requestErrorMessage(new ApiError(422, "the bank account is needed", "bank_needed"), "host")).toContain("Falta la cuenta bancaria");
        expect(requestErrorMessage(new ApiError(422, "this server does not take bank accounts", "bank_not_taken"), "host")).toContain("Recarga la página");
        // Matched on the code, not on the English words.
        expect(requestErrorMessage(new ApiError(422, "something else entirely", "bank_needed"), "host")).toContain("Falta la cuenta bancaria");
    });
});
