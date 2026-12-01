/** What the console says when the API refuses a request's approval, a bank account or an
 * institution's payout (docs/adr/0052). The API answers in English for whoever reads its logs; the
 * operator reads Spanish. Anything not listed keeps the API's words, which still say what failed. */
import { NO_BANK_KEY } from "@/lib/bank";
import { OperatorApiError } from "./api";

const KNOWN: [RegExp, string][] = [
    // Requests.
    [/this request is (approved|rejected)/, "Otra persona ya revisó esta solicitud. Recarga la lista."],
    [/unknown request/, "Esa solicitud ya no existe. Recarga la lista."],
    [/that email already has a center account/, "Ese correo ya tiene una cuenta en el portal de centros."],
    [/a center with that name exists/, "Ya hay un centro de acopio con ese nombre: cámbialo antes de aprobar."],
    [/unknown host/, "Esa institución ya no existe."],
    [/site must belong/, "La sede no es de esa institución: elige otra o ninguna."],
    // Institutions' payouts.
    [/paying institutions needs the custody key/, "Pagarles a las instituciones necesita la llave de custodia, y el servidor no la tiene."],
    [/this institution is paid at an account/, "Esta institución recibe en una cuenta de Zyrcle, no por transferencia."],
    [/this institution has no bank account yet/, "Esta institución todavía no tiene cuenta bancaria: regístrala primero."],
    [/a payout to this institution is pending/, "Ya hay un pago pendiente a esta institución: registra la transferencia o devuélvelo primero."],
    [/nothing is owed/, "No se le debe nada a esta institución."],
    [/custody key holds less/, "La llave de custodia tiene menos ZYR de los que se le deben: revisa la cadena antes de pagar."],
    [/this payout is (settled|refunded)/, "Ese pago ya se cerró. Recarga."],
    [/the Treasury refused: (.*)/, "La Tesorería rechazó la operación: $1"],
    // Bank accounts.
    [/no bank account/, "No tiene cuenta bancaria registrada."],
];

/** The API's own codes for these failures (apps/api: role_requests.py, host_payouts.py). The texts
 * above stay as a fallback for an API from before the codes. */
const BY_CODE: Record<string, string> = {
    request_reviewed: "Otra persona ya revisó esta solicitud. Recarga la lista.",
    center_email_taken: "Ese correo ya tiene una cuenta en el portal de centros.",
    center_name_taken: "Ya hay un centro de acopio con ese nombre: cámbialo antes de aprobar.",
    no_custody: "Pagarles a las instituciones necesita la llave de custodia, y el servidor no la tiene.",
    paid_at_account: "Esta institución recibe en una cuenta de Zyrcle, no por transferencia.",
    no_bank_account: "No tiene cuenta bancaria registrada: regístrala primero.",
    payout_pending: "Ya hay un pago pendiente a esta institución: registra la transferencia o devuélvelo primero.",
    nothing_owed: "No se le debe nada a esta institución.",
    custody_short: "La llave de custodia tiene menos ZYR de los que se le deben: revisa la cadena antes de pagar.",
    payout_closed: "Ese pago ya se cerró. Recarga.",
    bank_unreadable: "Esta cuenta no abre con la llave del servidor (¿la cambiaron?): pídela por otro medio.",
};

/** The Spanish for an operator action's failure. `bank`: the action needs the bank key, so a 503
 * means the server has none. */
export function consoleErrorText(e: unknown, opts: { bank?: boolean } = {}): string {
    if (!(e instanceof OperatorApiError)) return e instanceof Error ? e.message : String(e);
    if (e.status === 0 || e.code === "rate_limited") return e.message;
    if (e.code === "treasury_refused") return `La Tesorería rechazó la operación: ${e.message.replace(/^the Treasury refused: /, "")}`;
    if (e.code === "no_bank_key")
        return opts.bank ? NO_BANK_KEY : "Esta solicitud trae una cuenta bancaria, y el servidor no tiene la llave para guardarla: no se puede aprobar hasta que la pongan.";
    if (e.code && BY_CODE[e.code]) return BY_CODE[e.code];
    if (e.status === 503) {
        if (/does not open/.test(e.message)) return "Esta cuenta no abre con la llave del servidor (¿la cambiaron?): pídela por otro medio.";
        if (/not base64|32 bytes/.test(e.message)) return "La llave de cuentas bancarias del servidor está mal puesta: avísale a quien administra el servidor.";
        if (/bank key/.test(e.message))
            return opts.bank ? NO_BANK_KEY : "Esta solicitud trae una cuenta bancaria, y el servidor no tiene la llave para guardarla: no se puede aprobar hasta que la pongan.";
        if (opts.bank) return NO_BANK_KEY;
    }
    for (const [pattern, text] of KNOWN) {
        const m = pattern.exec(e.message);
        if (m) return text.replace("$1", m[1] ?? "");
    }
    return e.message;
}
