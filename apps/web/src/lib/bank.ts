/** Bank accounts as people type them and as the console shows them (docs/adr/0052). The account
 * number and the holder's ID are stored encrypted; what is shown without asking is the bank, the
 * kind of account, the holder and the last four digits. Shared by the public request form and the
 * console. */
import type { BankAccountIn, BankAccountView } from "@zyrcle/client";

export type AccountType = BankAccountIn["account_type"];
export type HolderIdType = BankAccountIn["holder_id_type"];

export const ACCOUNT_TYPES: Record<AccountType, string> = { ahorros: "Ahorros", corriente: "Corriente" };

export const HOLDER_ID_TYPES: Record<HolderIdType, string> = {
    CC: "Cédula (CC)",
    CE: "Cédula de extranjería (CE)",
    NIT: "NIT",
    PP: "Pasaporte (PP)",
};

/** The form's fields, as typed. */
export interface BankForm {
    bank: string;
    account_type: AccountType;
    number: string;
    holder_name: string;
    holder_id_type: HolderIdType;
    holder_id: string;
}

export const emptyBank = (holder_id_type: HolderIdType = "CC"): BankForm => ({
    bank: "",
    account_type: "ahorros",
    number: "",
    holder_name: "",
    holder_id_type,
    holder_id: "",
});

/** What the API keeps of a number or an ID: digits and letters (a passport has letters). */
const compact = (s: string) => s.replace(/[^0-9A-Za-z]/g, "");
const squash = (s: string) => s.trim().split(/\s+/).join(" ");

export type BankField = keyof BankForm;

/** What is wrong with each field, in words for the person typing. Empty: nothing. Mirrors the
 * API's rules (bank_vault.BankIn), so a form that passes here is not refused there. */
export function bankProblems(f: BankForm): Partial<Record<BankField, string>> {
    const out: Partial<Record<BankField, string>> = {};
    if (squash(f.bank).length < 2) out.bank = "Escribe el banco.";
    else if (f.bank.length > 80) out.bank = "El nombre del banco es muy largo.";
    const number = compact(f.number);
    if (number.length < 4) out.number = "Escribe el número de cuenta completo.";
    else if (f.number.length > 40) out.number = "Ese número es muy largo.";
    if (squash(f.holder_name).length < 2) out.holder_name = "Escribe a nombre de quién está la cuenta.";
    else if (f.holder_name.length > 200) out.holder_name = "El nombre es muy largo.";
    if (compact(f.holder_id).length < 3) out.holder_id = "Escribe el número del documento del titular.";
    else if (f.holder_id.length > 30) out.holder_id = "Ese documento es muy largo.";
    return out;
}

/** The body the API takes, cleaned the way it cleans it. */
export function bankBody(f: BankForm): BankAccountIn {
    return {
        bank: squash(f.bank),
        account_type: f.account_type,
        number: compact(f.number),
        holder_name: squash(f.holder_name),
        holder_id_type: f.holder_id_type,
        holder_id: compact(f.holder_id).toUpperCase(),
    };
}

/** "Bancolombia · Ahorros · terminada en 1234": which account it is, never the number. */
export function maskedAccount(v: Pick<BankAccountView, "bank" | "account_type" | "last4">): string {
    return `${v.bank} · ${ACCOUNT_TYPES[v.account_type] ?? v.account_type} · terminada en ${v.last4}`;
}

/** "Cafetería Central SAS (NIT)": whose account it is. */
export function accountHolder(v: Pick<BankAccountView, "holder_name" | "holder_id_type">): string {
    return `${v.holder_name} (${v.holder_id_type})`;
}

/** What the console and the forms say when the server has no bank key. */
export const NO_BANK_KEY = "El servidor no tiene la llave de cuentas bancarias: pídela por otro medio.";
