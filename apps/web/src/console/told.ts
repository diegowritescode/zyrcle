import type { Notified } from "./api";

/**
 * What the console says after giving someone a part (docs/adr/0051): whether the server told them,
 * and how. Nobody told is not an error, but it is the operator's job then, so it says so.
 *
 * `app` is false for people who are not participants (operators, center staff): they have no app,
 * so the only way the server reaches them is email.
 */
export function toldWhom(notified: Notified | undefined, app = true): { told: boolean; text: string } {
    const n = notified ?? [];
    if (n.includes("email") && n.includes("push")) return { told: true, text: "Le avisamos por correo y en su app." };
    if (n.includes("email")) return { told: true, text: "Le avisamos por correo, con el enlace y cómo entrar." };
    if (n.includes("push")) return { told: true, text: "Le avisamos en su app. No tiene correo de respaldo." };
    return {
        told: false,
        text: app
            ? "No pudimos avisarle: no tiene correo de respaldo ni la app con avisos. Díselo tú."
            : "No pudimos avisarle: el correo está apagado en el servidor. Díselo tú.",
    };
}

/** The same for a host's report recipients: who was just told they will get the certificate. */
export function toldRecipients(emails: string[] | undefined): string | null {
    if (!emails?.length) return null;
    return emails.length === 1
        ? `Le avisamos a ${emails[0]} qué va a recibir.`
        : `Les avisamos a ${emails.length} direcciones qué van a recibir.`;
}

/** After rejecting a request (docs/adr/0052): the person reads the reason where we could reach them. */
export function toldRejection(notified: Notified | undefined): { told: boolean; text: string } {
    const n = notified ?? [];
    if (n.includes("email") && n.includes("push")) return { told: true, text: "Le avisamos por correo y en su app, con la razón." };
    if (n.includes("email")) return { told: true, text: "Le avisamos por correo, con la razón." };
    if (n.includes("push")) return { told: true, text: "Le avisamos en su app, con la razón." };
    return { told: false, text: "No pudimos avisarle: no tiene correo ni la app con avisos, o el correo está apagado. Díselo tú." };
}

/** After registering an institution's transfer (docs/adr/0052): who got the amount and the reference. */
export function toldPaid(emails: string[] | undefined): { told: boolean; text: string } {
    if (!emails?.length)
        return { told: false, text: "No le llegó el aviso a nadie: la institución no tiene correos de informe o el correo está apagado. Avísale tú." };
    return {
        told: true,
        text: emails.length === 1 ? `Le avisamos a ${emails[0]} con el monto y la referencia.` : `Les avisamos a ${emails.length} direcciones con el monto y la referencia.`,
    };
}
