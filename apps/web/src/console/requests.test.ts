import { describe, expect, it } from "vitest";
import type { OperatorRequest } from "./api";
import { approveBody, approveProblem, approveStart, merchantIdFor, toldApproval } from "./requests";

const base: OperatorRequest = {
    id: "r1",
    kind: "merchant",
    status: "pending",
    note: null,
    created_at: "2026-11-30T12:00:00Z",
    reviewed_at: null,
    name: "Marta Ruiz",
    email: null,
    phone: "3001234567",
    details: { host_id: "h1", store_name: "Cafetería Central", nit: "900123456-7", site_id: "s1", place: "Bloque 7", hours: null, offer: "Café" },
    host_name: "Universidad Demo",
    account: { resident_id: "res1", address: "0xabc", email: "marta@correo.co" },
    bank: null,
    reviewed_by: null,
    result_ref: null,
};

const host: OperatorRequest = {
    ...base,
    kind: "host",
    email: "rectoria@u.edu.co",
    account: null,
    details: { org_name: "Universidad de Prueba", host_kind: "residential", payout_mode: "transfer", campuses: "Norte" },
};

describe("approving a request (docs/adr/0052)", () => {
    it("starts from what the request said, as the API would use it", () => {
        const f = approveStart(base);
        expect(f).toMatchObject({ name: "Cafetería Central", nit: "900123456-7", hostId: "h1", siteId: "s1", place: "Bloque 7", hours: "", offer: "Café" });
        expect(approveStart(host)).toMatchObject({ name: "Universidad de Prueba", hostKind: "residential", payoutMode: "transfer", monthlyReport: true });
        expect(approveStart({ ...base, kind: "collector", details: { host_id: null } })).toMatchObject({ name: "Marta Ruiz", hostId: null });
    });

    it("sends nothing the operator did not change", () => {
        const start = approveStart(base);
        expect(approveBody("merchant", start, { ...start, name: " Cafetería  Central " })).toEqual({});
    });

    it("sends each correction, and a cleared text as null so the API clears it", () => {
        const start = approveStart(base);
        const body = approveBody("merchant", start, { ...start, nit: "900999999", hostId: "h2", siteId: null, place: "  " });
        expect(body).toEqual({ nit: "900999999", host_id: "h2", site_id: null, place: null });
    });

    it("only sends the fields its kind can correct", () => {
        const start = approveStart({ ...base, kind: "center", details: { org_name: "La 80" } });
        expect(approveBody("center", start, { ...start, nit: "123", hostId: "h9", name: "Centro La 80" })).toEqual({ name: "Centro La 80" });
    });

    it("always says whether a host gets the monthly report", () => {
        const start = approveStart(host);
        expect(approveBody("host", start, start)).toEqual({ monthly_report: true });
        expect(approveBody("host", start, { ...start, monthlyReport: false, payoutMode: "account" })).toEqual({ monthly_report: false, payout_mode: "account" });
    });

    it("will not approve a store without its NIT or its institution", () => {
        const start = approveStart(base);
        expect(approveProblem("merchant", start)).toBeNull();
        expect(approveProblem("merchant", { ...start, nit: "12" })).toContain("NIT");
        expect(approveProblem("merchant", { ...start, hostId: null })).toContain("institución");
        expect(approveProblem("collector", { ...start, name: "  " })).toContain("nombre");
        expect(approveProblem("collector", { ...start, hostId: null })).toBeNull();
    });

    it("says who was told, and that a host without the report was told nothing", () => {
        const f = approveStart(host);
        expect(toldApproval(host, f, ["email"])).toMatchObject({ told: true, text: expect.stringContaining("rectoria@u.edu.co") });
        expect(toldApproval(host, f, []).told).toBe(false);
        const quiet = toldApproval(host, { ...f, monthlyReport: false }, []);
        expect(quiet.told).toBe(false);
        expect(quiet.text).toContain("No recibe el informe mensual");
        const merchant = toldApproval(base, approveStart(base), ["email", "push"]);
        expect(merchant.title).toContain("Cafetería Central");
        expect(merchant.text).toContain("por correo y en su app");
    });
});

describe("which merchant a redemption is", () => {
    const merchants = [
        { resident_id: "a", name: "Cafetería Central", nit: "900" },
        { resident_id: "b", name: "Papelería", nit: "901" },
        { resident_id: "c", name: "Papelería", nit: "901" },
    ];

    it("uses the id when the API sends it", () => {
        expect(merchantIdFor({ merchant_id: "z", merchant: "x", nit: "y" }, merchants)).toBe("z");
    });

    it("finds it by name and NIT only when exactly one matches", () => {
        expect(merchantIdFor({ merchant: "Cafetería Central", nit: "900" }, merchants)).toBe("a");
        expect(merchantIdFor({ merchant: "Papelería", nit: "901" }, merchants)).toBeNull();
        expect(merchantIdFor({ merchant: "Cafetería Central", nit: "999" }, merchants)).toBeNull();
        expect(merchantIdFor({ merchant: "Cafetería Central", nit: "900" }, undefined)).toBeNull();
    });
});
