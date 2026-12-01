/** The first screen after signing in on a phone, and the forms after it (docs/adr/0052). */
import { describe, expect, it } from "vitest";
import { choicesFor, firstScreen, formsToOpen, nothingToAsk, type Parts } from "./firstScreen";

const none: Parts = { collector: false, merchant: false };
const collector: Parts = { collector: true, merchant: false };
const both: Parts = { collector: true, merchant: true };

describe("firstScreen", () => {
  it("waits while the phone's flag is read", () => {
    expect(firstScreen({ seen: null, parts: none, gaveUp: false })).toBe("wait");
    expect(firstScreen({ seen: null, parts: null, gaveUp: true })).toBe("wait");
  });

  it("never shows twice on a phone", () => {
    expect(firstScreen({ seen: true, parts: none, gaveUp: false })).toBe("skip");
    expect(firstScreen({ seen: true, parts: null, gaveUp: false })).toBe("skip");
  });

  it("waits for the sign-in and the account on the first launch", () => {
    expect(firstScreen({ seen: false, parts: null, gaveUp: false })).toBe("wait");
  });

  it("shows once signed in, before Inicio", () => {
    expect(firstScreen({ seen: false, parts: none, gaveUp: false })).toBe("show");
    expect(firstScreen({ seen: false, parts: collector, gaveUp: false })).toBe("show");
  });

  it("skips an account that already collects and sells", () => {
    expect(firstScreen({ seen: false, parts: both, gaveUp: false })).toBe("skip");
    expect(nothingToAsk(both)).toBe(true);
    expect(nothingToAsk(collector)).toBe(false);
  });

  it("gives up for this launch without the network, and does not jump in later", () => {
    expect(firstScreen({ seen: false, parts: null, gaveUp: true })).toBe("skip");
    // The account loads after the wait ran out: Inicio is in use, so it stays skipped.
    expect(firstScreen({ seen: false, parts: none, gaveUp: true })).toBe("skip");
  });
});

describe("choicesFor", () => {
  it("offers the three choices to a new account", () => {
    expect(choicesFor(none)).toEqual(["recycle", "collector", "merchant"]);
    expect(choicesFor(null)).toEqual(["recycle", "collector", "merchant"]);
  });

  it("does not offer a part the account has", () => {
    expect(choicesFor(collector)).toEqual(["recycle", "merchant"]);
    expect(choicesFor(both)).toEqual(["recycle"]);
  });
});

describe("formsToOpen", () => {
  it("recycling alone opens no form", () => {
    expect(formsToOpen(["recycle"], none)).toEqual([]);
    expect(formsToOpen([], none)).toEqual([]);
  });

  it("opens the chosen form", () => {
    expect(formsToOpen(["recycle", "merchant"], none)).toEqual(["merchant"]);
    expect(formsToOpen(new Set(["collector"] as const), none)).toEqual(["collector"]);
  });

  it("opens both in order, collecting first, whatever the order they were ticked", () => {
    expect(formsToOpen(["merchant", "collector"], none)).toEqual(["collector", "merchant"]);
  });

  it("skips a part the account already has", () => {
    expect(formsToOpen(["collector", "merchant"], collector)).toEqual(["merchant"]);
  });
});
