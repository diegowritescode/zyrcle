/** What Cuenta shows for each part a person can ask for (docs/adr/0052). */
import type { RoleRequest } from "@zyrcle/client";
import { describe, expect, it } from "vitest";
import { partState, partStateLine } from "./status";

const req = (over: Partial<RoleRequest>): RoleRequest => ({
  id: "r",
  kind: "collector",
  status: "pending",
  note: null,
  created_at: "2026-11-30T10:00:00Z",
  reviewed_at: null,
  ...over,
});

describe("partState", () => {
  it("shows nothing for a part they have, whatever their requests say", () => {
    expect(partState("collector", true, [req({ status: "rejected" })])).toEqual({ kind: "has" });
  });

  it("offers to ask when there is no request, or the list has not loaded", () => {
    expect(partState("collector", false, [])).toEqual({ kind: "ask" });
    expect(partState("merchant", false, undefined)).toEqual({ kind: "ask" });
  });

  it("only counts requests of that kind", () => {
    expect(partState("merchant", false, [req({ kind: "collector" })])).toEqual({ kind: "ask" });
  });

  it("a pending request is in review", () => {
    expect(partState("collector", false, [req({})])).toEqual({ kind: "pending" });
  });

  it("a rejected one shows the team's note", () => {
    const r = req({ status: "rejected", note: "Falta el NIT." });
    expect(partState("collector", false, [r])).toEqual({ kind: "rejected", note: "Falta el NIT." });
  });

  it("an approved one whose part was taken away offers to ask again", () => {
    expect(partState("collector", false, [req({ status: "approved" })])).toEqual({ kind: "ask" });
  });

  it("the newest request decides, in whatever order they come", () => {
    const old = req({ id: "old", status: "rejected", note: "No", created_at: "2026-11-01T10:00:00Z" });
    const now = req({ id: "new", status: "pending", created_at: "2026-11-30T10:00:00Z" });
    expect(partState("collector", false, [old, now])).toEqual({ kind: "pending" });
    expect(partState("collector", false, [now, old])).toEqual({ kind: "pending" });
  });
});

describe("partStateLine", () => {
  it("says the request is in review", () => {
    expect(partStateLine("collector", { kind: "pending" })).toBe("Tu solicitud como recolector está en revisión.");
    expect(partStateLine("merchant", { kind: "pending" })).toBe("Tu solicitud como comercio está en revisión.");
  });

  it("says why it was not approved", () => {
    expect(partStateLine("collector", { kind: "rejected", note: "Falta tu teléfono." })).toBe(
      "Tu solicitud como recolector no fue aprobada: Falta tu teléfono.",
    );
    expect(partStateLine("merchant", { kind: "rejected", note: null })).toBe("Tu solicitud como comercio no fue aprobada.");
  });

  it("says nothing otherwise", () => {
    expect(partStateLine("collector", { kind: "ask" })).toBeNull();
    expect(partStateLine("collector", { kind: "has" })).toBeNull();
  });
});
