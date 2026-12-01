/**
 * The first screen after signing in on a phone, "¿Qué quieres hacer en Zyrcle?" (docs/adr/0052):
 * when it shows and which request forms follow it. Plain logic, tested in firstScreen.test.ts; the
 * hook that reads the phone's flag is useFirstScreen.ts.
 */

/** A part someone asks for from the app. Institutions and collection centers ask from the web. */
export type Part = "collector" | "merchant";

/** The parts this account already has (Me.collector and Me.merchant). */
export interface Parts {
  collector: boolean;
  merchant: boolean;
}

/** What the person ticks: recycling needs no request; the other two open their forms. */
export type Choice = "recycle" | Part;

/** How long the first launch waits for the sign-in and the account before giving up for now. */
export const FIRST_SCREEN_WAIT_MS = 4_000;

/**
 * - `wait`: not known yet (the phone's flag, or the account's parts, are loading).
 * - `show`: open the first screen before Inicio.
 * - `skip`: go on to Inicio.
 */
export type FirstScreenDecision = "wait" | "show" | "skip";

export function firstScreen({
  seen,
  parts,
  gaveUp,
}: {
  /** Whether this phone already showed it; null while the flag is read. */
  seen: boolean | null;
  /** The signed-in account's parts; null until signed in and the account is loaded. */
  parts: Parts | null;
  /** The wait ran out (no network, say): Inicio now, the screen on a later launch. Once true it
   * stays true for the session, so the screen never jumps in over Inicio while in use. */
  gaveUp: boolean;
}): FirstScreenDecision {
  if (seen === null) return "wait";
  if (seen) return "skip";
  if (gaveUp) return "skip";
  if (parts === null) return "wait";
  return nothingToAsk(parts) ? "skip" : "show";
}

/** An account that collects and sells already has nothing to ask for: the screen is spent. */
export function nothingToAsk(parts: Parts): boolean {
  return parts.collector && parts.merchant;
}

/** The choices the screen offers: never a part the account already has. */
export function choicesFor(parts: Parts | null): Choice[] {
  return (["recycle", "collector", "merchant"] as const).filter((c) => c === "recycle" || !parts?.[c]);
}

/** The forms to open after "Continuar", in order: collecting first, then the store. */
export function formsToOpen(chosen: Iterable<Choice>, parts: Parts | null): Part[] {
  const set = new Set(chosen);
  return (["collector", "merchant"] as const).filter((p) => set.has(p) && !parts?.[p]);
}
