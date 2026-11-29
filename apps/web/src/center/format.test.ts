import { describe, expect, it } from "vitest";
import { kgToGrams } from "./format";

describe("kgToGrams", () => {
    it("reads a comma or a point as the decimal mark", () => {
        expect(kgToGrams("12,5")).toBe(12_500);
        expect(kgToGrams("0.173")).toBe(173);
        expect(kgToGrams(" 3 ")).toBe(3_000);
    });
    it("is not a number when nothing or text was typed", () => {
        expect(kgToGrams("")).toBeNaN();
        expect(kgToGrams("doce")).toBeNaN();
    });
});
