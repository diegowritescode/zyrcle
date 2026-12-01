/**
 * The request forms of the app (docs/adr/0052): what a person types, checked here with the API's
 * own rules (role_requests.py, bank_vault.py) so a mistake is shown on its field before sending,
 * and the API's answers in plain Spanish. Plain logic, tested in form.test.ts.
 */
import { ApiError, TOO_FAST, type AppRequestIn, type BankAccountIn, type RequestOptions } from "@zyrcle/client";
import type { Part } from "./firstScreen";

export interface BankDraft {
  bank: string;
  account_type: BankAccountIn["account_type"] | null;
  number: string;
  holder_name: string;
  holder_id_type: BankAccountIn["holder_id_type"] | null;
  holder_id: string;
}

export interface RequestDraft {
  name: string;
  phone: string;
  /** The institution: optional to collect (null is "cualquiera"), required for a store. */
  host_id: string | null;
  store_name: string;
  nit: string;
  site_id: string | null;
  place: string;
  hours: string;
  offer: string;
  bank: BankDraft;
}

export type BankField = keyof BankDraft;
export type RequestField = Exclude<keyof RequestDraft, "bank"> | BankField;
export type FieldErrors<F extends string> = Partial<Record<F, string>>;

export const emptyBank = (): BankDraft => ({
  bank: "",
  account_type: null,
  number: "",
  holder_name: "",
  holder_id_type: null,
  holder_id: "",
});

export const emptyDraft = (): RequestDraft => ({
  name: "",
  phone: "",
  host_id: null,
  store_name: "",
  nit: "",
  site_id: null,
  place: "",
  hours: "",
  offer: "",
  bank: emptyBank(),
});

/** What each field is called on screen, also to say which one the API refused. */
export const FIELD_LABELS: Record<RequestField, string> = {
  name: "Tu nombre",
  phone: "Teléfono o WhatsApp",
  host_id: "Institución",
  site_id: "Sede",
  store_name: "Nombre de la tienda",
  nit: "NIT",
  place: "Dónde queda",
  hours: "Horario",
  offer: "Qué vende",
  bank: "Banco",
  account_type: "Tipo de cuenta",
  number: "Número de cuenta",
  holder_name: "Nombre del titular",
  holder_id_type: "Tipo de documento",
  holder_id: "Número de documento",
};

/** The API's limits (role_requests.py, bank_vault.py), for the inputs' maxLength. */
export const MAX_LENGTH: Partial<Record<RequestField, number>> = {
  name: 200,
  phone: 40,
  store_name: 200,
  nit: 32,
  place: 200,
  hours: 120,
  offer: 300,
  bank: 80,
  number: 40,
  holder_name: 200,
  holder_id: 30,
};

/** "  Tienda   La 70 " -> "Tienda La 70", as the API stores it. */
export const clean = (s: string) => s.split(/\s+/).filter(Boolean).join(" ");
/** Account numbers and IDs keep digits and letters, as the API does. */
const compact = (s: string) => s.replace(/[^0-9A-Za-z]/g, "");
const PHONE = /^\+?[0-9 ()-]{7,40}$/;

function checkPhone(phone: string): string | null {
  const p = phone.trim();
  if (!p) return "Escribe un teléfono o WhatsApp.";
  if (!PHONE.test(p) || p.replace(/\D/g, "").length < 7) return "Escribe solo el número, con al menos 7 dígitos.";
  return null;
}

/** A bank account ready to send, or what is wrong with each field. */
export function buildBank(d: BankDraft): { bank: BankAccountIn } | { errors: FieldErrors<BankField> } {
  const errors: FieldErrors<BankField> = {};
  if (clean(d.bank).length < 2) errors.bank = "Escribe el nombre del banco.";
  if (!d.account_type) errors.account_type = "Elige ahorros o corriente.";
  if (compact(d.number).length < 4) errors.number = "Escribe el número de la cuenta.";
  if (clean(d.holder_name).length < 2) errors.holder_name = "Escribe el nombre del titular de la cuenta.";
  if (!d.holder_id_type) errors.holder_id_type = "Elige el tipo de documento.";
  if (compact(d.holder_id).length < 3) errors.holder_id = "Escribe el número de documento del titular.";
  if (Object.keys(errors).length || !d.account_type || !d.holder_id_type) return { errors };
  return {
    bank: {
      bank: clean(d.bank),
      account_type: d.account_type,
      number: d.number.trim(),
      holder_name: clean(d.holder_name),
      holder_id_type: d.holder_id_type,
      holder_id: d.holder_id.trim(),
    },
  };
}

/**
 * The body for `api.askForPart`, or what is wrong with each field. A store needs its name, NIT
 * and institution; its bank account only when the server takes bank accounts (`options.bank`):
 * then it is required, and without it the form does not ask and nothing is sent.
 */
export function buildRequest(
  kind: Part,
  d: RequestDraft,
  options: Pick<RequestOptions, "bank" | "hosts">,
): { body: AppRequestIn } | { errors: FieldErrors<RequestField> } {
  const errors: FieldErrors<RequestField> = {};
  const name = clean(d.name);
  if (name.length < 2) errors.name = "Escribe tu nombre.";
  const phone = checkPhone(d.phone);
  if (phone) errors.phone = phone;
  const host = d.host_id ? options.hosts.find((h) => h.id === d.host_id) : undefined;
  if (d.host_id && !host) errors.host_id = "Esa institución ya no está en la lista. Elige otra.";

  if (kind === "collector") {
    if (Object.keys(errors).length) return { errors };
    return { body: { kind, name, phone: d.phone.trim(), host_id: host?.id ?? null } };
  }

  if (!clean(d.store_name)) errors.store_name = "Escribe el nombre de la tienda.";
  if (compact(d.nit).length < 3) errors.nit = "Escribe el NIT de la tienda.";
  if (!d.host_id) errors.host_id = "Elige la institución donde queda la tienda.";
  const site = d.site_id ? host?.sites.find((s) => s.id === d.site_id) : undefined;
  if (d.site_id && host && !site) errors.site_id = "Esa sede no es de la institución elegida.";
  let bank: BankAccountIn | undefined;
  if (options.bank) {
    const built = buildBank(d.bank);
    if ("errors" in built) Object.assign(errors, built.errors);
    else bank = built.bank;
  }
  if (Object.keys(errors).length) return { errors };
  const optional = (s: string) => clean(s) || undefined;
  return {
    body: {
      kind,
      name,
      phone: d.phone.trim(),
      host_id: host!.id,
      store_name: clean(d.store_name),
      nit: clean(d.nit),
      site_id: site?.id ?? null,
      place: optional(d.place),
      hours: optional(d.hours),
      offer: optional(d.offer),
      ...(bank ? { bank } : {}),
    },
  };
}

/** The first field with a mistake, in the order they are on screen. */
export function firstErrorField<F extends string>(errors: FieldErrors<F>, order: readonly F[]): F | null {
  return order.find((f) => errors[f]) ?? null;
}

export const REQUEST_FIELD_ORDER: readonly RequestField[] = [
  "name",
  "phone",
  "store_name",
  "nit",
  "host_id",
  "site_id",
  "place",
  "hours",
  "offer",
  "bank",
  "account_type",
  "number",
  "holder_name",
  "holder_id_type",
  "holder_id",
];

/** Where pydantic says the mistake is (`loc`) -> the field on screen. */
const LOC_FIELD: Record<string, RequestField> = {
  name: "name",
  phone: "phone",
  host_id: "host_id",
  site_id: "site_id",
  store_name: "store_name",
  nit: "nit",
  place: "place",
  hours: "hours",
  offer: "offer",
  bank: "bank",
  account_type: "account_type",
  number: "number",
  holder_name: "holder_name",
  holder_id_type: "holder_id_type",
  holder_id: "holder_id",
};

/** The field a 422 points at: pydantic's list of errors arrives as JSON in the message. */
function invalidField(message: string): { field: RequestField | null; text: string } | null {
  let detail: unknown;
  try {
    detail = JSON.parse(message);
  } catch {
    return null;
  }
  if (!Array.isArray(detail) || detail.length === 0) return null;
  const first = detail[0] as { loc?: unknown[]; msg?: string };
  const loc = (first.loc ?? []).filter((x): x is string => typeof x === "string" && x !== "body");
  const field = loc.length ? (LOC_FIELD[loc[loc.length - 1]] ?? null) : null;
  return { field, text: first.msg ?? "" };
}

const PART_NAME: Record<Part, string> = { collector: "recolector", merchant: "comercio" };

export interface FormError {
  message: string;
  /** The field to mark, when the API said which one. */
  field?: RequestField;
}

/** Spanish for a failed request or bank account (docs/adr/0052). */
export function requestErrorMessage(e: unknown, kind?: Part): FormError {
  if (!(e instanceof ApiError)) return { message: "Algo salió mal. Intenta de nuevo." };
  if (e.code === "rate_limited" || e.status === 429) return { message: TOO_FAST };
  if (e.status === 0) return { message: e.message };
  const d = e.message;
  if (e.status === 409) {
    if (e.code === "has_part" || /already have this part/.test(d))
      return { message: kind === "merchant" ? "Ya tienes un comercio en Zyrcle." : "Ya eres recolector de Zyrcle." };
    if (e.code === "request_pending" || /pending request/.test(d))
      return {
        message: `Ya tienes una solicitud como ${PART_NAME[kind ?? "collector"]} en revisión. El equipo de Zyrcle te avisa cuando la revise.`,
      };
    return { message: "Ya tienes una solicitud igual en revisión." };
  }
  if (e.status === 422) {
    if (e.code === "bank_needed" || /bank account is needed/.test(d)) return { message: "Falta la cuenta para recibir pesos.", field: "bank" };
    if (e.code === "bank_not_taken" || /does not take bank accounts/.test(d))
      return { message: "Por ahora Zyrcle no recibe cuentas bancarias desde la app. Intenta de nuevo en un rato." };
    if (/site must belong/.test(d)) return { message: "Esa sede no es de la institución elegida.", field: "site_id" };
    if (/NIT is too short/.test(d)) return { message: "El NIT es muy corto.", field: "nit" };
    if (/needs its name, its NIT and its campus/.test(d))
      return { message: "La tienda necesita su nombre, su NIT y su institución." };
    const invalid = invalidField(d);
    if (invalid?.field) return { message: `Revisa «${FIELD_LABELS[invalid.field]}».`, field: invalid.field };
    return { message: "Revisa los datos e intenta de nuevo." };
  }
  if (e.status === 404 && /unknown host/.test(d))
    return { message: "Esa institución ya no está en la lista. Elige otra.", field: "host_id" };
  if (e.code === "needs_phone") return { message: "Esto se hace desde la app de Zyrcle en tu teléfono." };
  if (e.status === 403) return { message: "Esta función es para comercios." };
  if (e.status === 503) return { message: "El servidor no puede guardar cuentas bancarias ahora. Intenta más tarde." };
  return { message: "No pudimos enviarlo. Intenta de nuevo." };
}
