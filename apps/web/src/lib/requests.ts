/** The public request forms (docs/adr/0052): an institution asks to host Zyrcle's containers, a
 * collection center asks to buy its material. No account: a person on Zyrcle's team reviews each
 * one. What is checked here mirrors the API (role_requests.WebRequestIn), so a form that passes is
 * not refused for its shape; the API still has the last word. */
import { ApiError, TOO_FAST, type HostKind, type WebRequestIn } from "@zyrcle/client";
import { bankBody, bankProblems, emptyBank, type BankForm } from "./bank";

export type PayoutMode = NonNullable<WebRequestIn["payout_mode"]>;
export type WebKind = WebRequestIn["kind"];

/** The words a person uses for each kind of institution. */
export const HOST_KINDS: Record<HostKind, string> = {
    university: "Universidad",
    residential: "Conjunto residencial",
    business: "Empresa",
    public: "Espacio público",
};

export interface InstitutionForm {
    org_name: string;
    host_kind: HostKind | "";
    name: string;
    email: string;
    phone: string;
    campuses: string;
    address: string;
    payout_mode: PayoutMode;
    bank: BankForm;
    note: string;
}

export interface CenterForm {
    org_name: string;
    tax_id: string;
    address: string;
    name: string;
    email: string;
    phone: string;
    note: string;
}

export const emptyInstitution = (): InstitutionForm => ({
    org_name: "",
    host_kind: "",
    name: "",
    email: "",
    phone: "",
    campuses: "",
    address: "",
    payout_mode: "transfer",
    // An institution's account is in its own name, so its NIT is the likely ID.
    bank: emptyBank("NIT"),
    note: "",
});

export const emptyCenter = (): CenterForm => ({ org_name: "", tax_id: "", address: "", name: "", email: "", phone: "", note: "" });

/** The bank account is asked for only for transfers, and only when the server can keep it. */
export const needsBank = (f: Pick<InstitutionForm, "payout_mode">, bankEnabled: boolean) => bankEnabled && f.payout_mode === "transfer";

/** Field name (`bank.number` for the account's) to what is wrong with it. Empty: nothing. */
export type Problems = Record<string, string>;

const PHONE = /^\+?[0-9 ()-]{7,40}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const squash = (s: string) => s.trim().split(/\s+/).join(" ");
/** People write 300.123.4567; the API takes digits, spaces, dashes and parentheses. */
const phoneOf = (s: string) => s.trim().replace(/\./g, " ");
const optional = (s: string) => squash(s) || undefined;

function contactProblems(f: { name: string; email: string; phone: string }, out: Problems) {
    if (squash(f.name).length < 2) out.name = "Escribe tu nombre.";
    else if (f.name.length > 200) out.name = "El nombre es muy largo.";
    if (!EMAIL.test(f.email.trim())) out.email = "Escribe un correo válido, como nombre@institucion.edu.co.";
    else if (f.email.length > 254) out.email = "El correo es muy largo.";
    if (!PHONE.test(phoneOf(f.phone))) out.phone = "Escribe un teléfono de al menos 7 dígitos, como 300 123 4567.";
}

function lengthProblem(out: Problems, field: string, value: string, max: number) {
    if (value.length > max) out[field] = `Usa menos de ${max} caracteres.`;
}

export function institutionProblems(f: InstitutionForm, bankEnabled: boolean): Problems {
    const out: Problems = {};
    if (squash(f.org_name).length < 2) out.org_name = "Escribe el nombre de la institución.";
    else lengthProblem(out, "org_name", f.org_name, 200);
    if (!f.host_kind) out.host_kind = "Elige qué tipo de institución es.";
    contactProblems(f, out);
    lengthProblem(out, "campuses", f.campuses, 1000);
    lengthProblem(out, "address", f.address, 300);
    lengthProblem(out, "note", f.note, 1000);
    if (needsBank(f, bankEnabled)) {
        for (const [field, problem] of Object.entries(bankProblems(f.bank))) out[`bank.${field}`] = problem;
    }
    return out;
}

export function centerProblems(f: CenterForm): Problems {
    const out: Problems = {};
    if (squash(f.org_name).length < 2) out.org_name = "Escribe el nombre del centro de acopio.";
    else lengthProblem(out, "org_name", f.org_name, 200);
    lengthProblem(out, "tax_id", f.tax_id, 32);
    contactProblems(f, out);
    lengthProblem(out, "address", f.address, 300);
    lengthProblem(out, "note", f.note, 1000);
    return out;
}

export function institutionBody(f: InstitutionForm, bankEnabled: boolean): WebRequestIn {
    return {
        kind: "host",
        org_name: squash(f.org_name),
        host_kind: f.host_kind || undefined,
        name: squash(f.name),
        email: f.email.trim(),
        phone: phoneOf(f.phone),
        campuses: optional(f.campuses),
        address: optional(f.address),
        payout_mode: f.payout_mode,
        note: optional(f.note),
        // Never sent when the server cannot keep it: it would refuse the whole request.
        bank: needsBank(f, bankEnabled) ? bankBody(f.bank) : undefined,
    };
}

export function centerBody(f: CenterForm): WebRequestIn {
    return {
        kind: "center",
        org_name: squash(f.org_name),
        tax_id: optional(f.tax_id),
        address: optional(f.address),
        name: squash(f.name),
        email: f.email.trim(),
        phone: phoneOf(f.phone),
        note: optional(f.note),
    };
}

function fieldNames(kind: WebKind): Record<string, string> {
    return {
        name: "tu nombre",
        email: "el correo",
        phone: "el teléfono",
        org_name: kind === "host" ? "el nombre de la institución" : "el nombre del centro",
        host_kind: "el tipo de institución",
        campuses: "las sedes",
        tax_id: "el NIT",
        address: "la dirección",
        note: "la nota",
        payout_mode: "cómo recibe su 10 %",
        "bank.bank": "el banco",
        "bank.account_type": "el tipo de cuenta",
        "bank.number": "el número de cuenta",
        "bank.holder_name": "el titular de la cuenta",
        "bank.holder_id_type": "el tipo de documento del titular",
        "bank.holder_id": "el documento del titular",
    };
}

/** "a", "a y b", "a, b y c". */
const listOf = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`);

/** The fields a 422 from the API's validation names, in words. The shared client keeps that answer
 * as the JSON of FastAPI's error list. */
export function invalidFields(message: string, kind: WebKind): string[] {
    let errors: unknown;
    try {
        errors = JSON.parse(message);
    } catch {
        return [];
    }
    if (!Array.isArray(errors)) return [];
    const names = fieldNames(kind);
    const out: string[] = [];
    for (const err of errors) {
        const loc: unknown[] = Array.isArray(err?.loc) ? err.loc : [];
        const path = loc.filter((p) => p !== "body").join(".");
        const name = names[path];
        if (name && !out.includes(name)) out.push(name);
    }
    return out;
}

/** What the form says when the API refuses the request. */
export function requestErrorMessage(e: unknown, kind: WebKind): string {
    if (!(e instanceof ApiError)) return "Algo salió mal. Intenta de nuevo.";
    if (e.status === 0) return e.message;
    if (e.status === 429 || e.code === "rate_limited") return TOO_FAST;
    // The API's own codes (role_requests.py); its English words are for its logs.
    if (e.code === "request_pending") return "Ya hay una solicitud pendiente con ese correo. El equipo de Zyrcle la está revisando y te va a contactar.";
    if (e.code === "bank_not_taken")
        return "En este momento no podemos recibir cuentas bancarias por aquí. Recarga la página y envía la solicitud sin ella: el equipo de Zyrcle te la pide por otro medio.";
    if (e.code === "bank_needed") return "Falta la cuenta bancaria de la institución.";
    if (e.status === 422) {
        if (e.code === "invalid_email") return "Ese correo no parece válido. Revísalo.";
        const fields = invalidFields(e.message, kind);
        if (fields.length) return `Revisa ${listOf(fields)}.`;
        if (/kind of institution/.test(e.message)) return "Elige qué tipo de institución es.";
        return "Revisa los datos del formulario.";
    }
    return "No pudimos enviar la solicitud. Intenta de nuevo en un momento.";
}
