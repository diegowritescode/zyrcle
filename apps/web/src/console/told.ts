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
