/** Approving a request in the console (docs/adr/0052): the dialog starts from what the request
 * said, the operator corrects what is wrong, and only the corrections are sent: the API keeps the
 * request's value for every field it does not receive. */
import type { HostKind } from "@zyrcle/client";
import type { ApproveIn, Notified, OperatorRequest, PayoutMode, RequestKind } from "./api";
import { toldWhom } from "./told";

export const KIND_LABEL: Record<RequestKind, string> = {
    collector: "Recolector",
    merchant: "Comercio",
    host: "Institución",
    center: "Centro de acopio",
};

export const PAYOUT_LABEL: Record<PayoutMode, string> = {
    transfer: "Transferencia a su cuenta bancaria",
    account: "A la cuenta en Zyrcle de su tienda",
};

/** What the dialog edits. Text as typed; `null` for "none" in the institution and site pickers. */
export interface ApproveFields {
    name: string;
    hostId: string | null;
    nit: string;
    siteId: string | null;
    place: string;
    hours: string;
    offer: string;
    hostKind: HostKind;
    payoutMode: PayoutMode;
    monthlyReport: boolean;
}

/** The fields each kind of request can correct, as the API reads them. */
const EDITABLE: Record<RequestKind, (keyof ApproveFields)[]> = {
    collector: ["name", "hostId"],
    merchant: ["name", "nit", "hostId", "siteId", "place", "hours", "offer"],
    host: ["name", "hostKind", "payoutMode"],
    center: ["name"],
};

/** The dialog's first values: what the request said, as the API would use it if nothing changed. */
export function approveStart(r: OperatorRequest): ApproveFields {
    const d = r.details ?? {};
    const name =
        r.kind === "merchant" ? d.store_name || r.name : r.kind === "host" || r.kind === "center" ? d.org_name || r.name : r.name;
    return {
        name: name ?? "",
        hostId: d.host_id ?? null,
        nit: d.nit ?? "",
        siteId: d.site_id ?? null,
        place: d.place ?? "",
        hours: d.hours ?? "",
        offer: d.offer ?? "",
        hostKind: d.host_kind ?? "university",
        payoutMode: d.payout_mode ?? "transfer",
        monthlyReport: true,
    };
}

const text = (s: string) => s.trim().split(/\s+/).join(" ");
const textOrNull = (s: string) => text(s) || null;

/** Only what the operator changed, plus a host's monthly report (always said, it has no value in
 * the request). A cleared optional text is sent as `null`, so the API clears it too. */
export function approveBody(kind: RequestKind, start: ApproveFields, now: ApproveFields): ApproveIn {
    const body: ApproveIn = {};
    const changed = (k: keyof ApproveFields) => EDITABLE[kind].includes(k) && (typeof now[k] === "string" ? text(now[k] as string) !== text(start[k] as string) : now[k] !== start[k]);
    if (changed("name")) body.name = text(now.name);
    if (changed("nit")) body.nit = text(now.nit);
    if (changed("hostId")) body.host_id = now.hostId;
    if (changed("siteId")) body.site_id = now.siteId;
    if (changed("place")) body.place = textOrNull(now.place);
    if (changed("hours")) body.hours = textOrNull(now.hours);
    if (changed("offer")) body.offer = textOrNull(now.offer);
    if (changed("hostKind")) body.host_kind = now.hostKind;
    if (changed("payoutMode")) body.payout_mode = now.payoutMode;
    if (kind === "host") body.monthly_report = now.monthlyReport;
    return body;
}

/** Why the dialog cannot approve yet, or null. Mirrors the API's limits. */
export function approveProblem(kind: RequestKind, f: ApproveFields): string | null {
    const name = text(f.name);
    if (!name) return kind === "collector" ? "Falta el nombre del recolector." : "Falta el nombre.";
    if (name.length > 200) return "El nombre es muy largo.";
    if (kind === "merchant") {
        if (text(f.nit).length < 3) return "Falta el NIT de la tienda.";
        if (text(f.nit).length > 32) return "El NIT es muy largo.";
        if (!f.hostId) return "Elige la institución donde queda la tienda.";
        if (f.place.length > 200 || f.hours.length > 120 || f.offer.length > 300) return "Uno de los textos es muy largo.";
    }
    return null;
}

/** The confirmation after approving: what the person can do now, and whether they were told. */
export function toldApproval(r: OperatorRequest, f: ApproveFields, notified: Notified | undefined): { told: boolean; title: string; text: string } {
    const name = text(f.name);
    switch (r.kind) {
        case "collector":
            return { ...toldWhom(notified), title: `${name} ya es recolector: verá «Abrir recolección» en Cuenta` };
        case "merchant":
            return { ...toldWhom(notified), title: `${name} ya cobra con Zyrcle: verá «Abrir comercio» en Cuenta` };
        case "center":
            return { ...toldWhom(notified, false), title: `${name} ya tiene su portal. Pon sus precios en Precios` };
        case "host": {
            const title = `${name} ya es anfitrión. Crea sus sedes en Sedes`;
            if (!f.monthlyReport) return { told: false, title, text: "No recibe el informe mensual, así que no le enviamos nada: avísale tú." };
            if ((notified ?? []).includes("email"))
                return { told: true, title, text: `Le avisamos a ${r.email} que va a recibir el certificado mensual.` };
            return { ...toldWhom([], false), title };
        }
    }
}

/** Which merchant a redemption is, to show the account the pesos go to. The API's redemption list
 * names the merchant but does not send its id yet; until it does, the merchant is found by its
 * name and NIT, and only when exactly one matches: never a guess. */
export function merchantIdFor(
    r: { merchant_id?: string; merchant: string; nit: string },
    merchants: { resident_id: string; name: string; nit: string }[] | undefined,
): string | null {
    if (r.merchant_id) return r.merchant_id;
    const same = (merchants ?? []).filter((m) => m.name === r.merchant && m.nit === r.nit);
    return same.length === 1 ? same[0].resident_id : null;
}
