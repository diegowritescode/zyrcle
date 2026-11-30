import { describe, expect, it } from "vitest";
import { toldRecipients, toldWhom } from "./told";

describe("what the console says after giving someone a part (docs/adr/0051)", () => {
    it("names the channels the welcome went out on", () => {
        expect(toldWhom(["email", "push"]).text).toContain("por correo y en su app");
        expect(toldWhom(["email"]).told).toBe(true);
        expect(toldWhom(["push"]).text).toContain("No tiene correo de respaldo");
    });

    it("tells the operator to do it themselves when nobody could be told", () => {
        const participant = toldWhom([]);
        expect(participant.told).toBe(false);
        expect(participant.text).toContain("Díselo tú");
        expect(toldWhom(undefined, false).text).toContain("el correo está apagado");
    });

    it("counts the report recipients told, and says nothing when there were none", () => {
        expect(toldRecipients([])).toBeNull();
        expect(toldRecipients(["rectoria@u.test"])).toContain("rectoria@u.test");
        expect(toldRecipients(["a@u.test", "b@u.test"])).toContain("2 direcciones");
    });
});
