/**
 * What Cuenta shows for each part a person can ask for (docs/adr/0052): the button to ask, the
 * state of the last request, or nothing when they already have the part. Plain logic, tested in
 * status.test.ts.
 */
import type { RoleRequest } from "@zyrcle/client";
import type { Part } from "./firstScreen";

export type PartState =
  /** They have it: the role's own card ("Abrir recolección", "Abrir comercio") shows instead. */
  | { kind: "has" }
  /** Nothing asked yet, or asked and approved but the part was later taken away. */
  | { kind: "ask" }
  | { kind: "pending" }
  /** They can ask again; the team's note says why not. */
  | { kind: "rejected"; note: string | null };

/** The last request of that kind decides. The API lists them newest first; this does not rely on it. */
export function partState(part: Part, hasPart: boolean, requests: RoleRequest[] | undefined): PartState {
  if (hasPart) return { kind: "has" };
  const last = (requests ?? [])
    .filter((r) => r.kind === part)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (last?.status === "pending") return { kind: "pending" };
  if (last?.status === "rejected") return { kind: "rejected", note: last.note };
  return { kind: "ask" };
}

const AS: Record<Part, string> = { collector: "como recolector", merchant: "como comercio" };

/** The line above the button, or null when there is nothing to say. */
export function partStateLine(part: Part, state: PartState): string | null {
  if (state.kind === "pending") return `Tu solicitud ${AS[part]} está en revisión.`;
  if (state.kind === "rejected")
    return state.note
      ? `Tu solicitud ${AS[part]} no fue aprobada: ${state.note}`
      : `Tu solicitud ${AS[part]} no fue aprobada.`;
  return null;
}
