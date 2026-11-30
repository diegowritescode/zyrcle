import { describe, expect, it } from "vitest";
import { placesFor } from "./places";

describe("the bar's own places (docs/adr/0051)", () => {
    it("shows nothing of anyone's to a visitor", () => {
        expect(placesFor({ participant: false, operator: false, center: false })).toEqual([]);
    });

    it("shows each person only the parts they are signed in to", () => {
        expect(placesFor({ participant: true, operator: false, center: false }).map((p) => p.to)).toEqual(["/recycling"]);
        expect(placesFor({ participant: false, operator: true, center: false }).map((p) => p.to)).toEqual(["/console"]);
        expect(placesFor({ participant: false, operator: false, center: true }).map((p) => p.to)).toEqual(["/center"]);
    });

    it("lists every part when one browser holds several sessions", () => {
        expect(placesFor({ participant: true, operator: true, center: true }).map((p) => p.label)).toEqual(["Reciclar", "Portal del centro", "Consola"]);
    });
});
