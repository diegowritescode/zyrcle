/** The request forms: checked with the API's rules before sending, and its answers in Spanish (docs/adr/0052). */
import { ApiError, TOO_FAST, type RequestOptions } from "@zyrcle/client";
import { describe, expect, it } from "vitest";
import {
  buildBank,
  buildRequest,
  emptyDraft,
  firstErrorField,
  REQUEST_FIELD_ORDER,
  requestErrorMessage,
  type BankDraft,
  type RequestDraft,
} from "./form";

const options: RequestOptions = {
  bank: true,
  hosts: [
    { id: "itm", name: "ITM", sites: [{ id: "fraternidad", name: "Fraternidad" }, { id: "robledo", name: "Robledo" }] },
    { id: "udea", name: "UdeA", sites: [] },
  ],
};
const noBank: RequestOptions = { ...options, bank: false };

const account: BankDraft = {
  bank: " Bancolombia ",
  account_type: "ahorros",
  number: "123-456789-01",
  holder_name: "Ana  Pérez",
  holder_id_type: "CC",
  holder_id: "1.017.555.444",
};

const draft = (over: Partial<RequestDraft> = {}): RequestDraft => ({
  ...emptyDraft(),
  name: "  Ana   Pérez ",
  phone: " +57 300 123 4567 ",
  ...over,
});

const store = (over: Partial<RequestDraft> = {}) =>
  draft({
    store_name: " Café  del bloque 7 ",
    nit: "900.123.456-7",
    host_id: "itm",
    site_id: "robledo",
    place: " Bloque 7, primer piso ",
    hours: "",
    offer: "Café y empanadas",
    bank: account,
    ...over,
  });

describe("collector requests", () => {
  it("sends the name, the phone and any institution", () => {
    expect(buildRequest("collector", draft(), options)).toEqual({
      body: { kind: "collector", name: "Ana Pérez", phone: "+57 300 123 4567", host_id: null },
    });
    expect(buildRequest("collector", draft({ host_id: "udea" }), options)).toEqual({
      body: { kind: "collector", name: "Ana Pérez", phone: "+57 300 123 4567", host_id: "udea" },
    });
  });

  it("never sends store fields or a bank account", () => {
    const out = buildRequest("collector", draft({ store_name: "x", nit: "123", bank: account }), options);
    expect("body" in out && Object.keys(out.body).sort()).toEqual(["host_id", "kind", "name", "phone"]);
  });

  it("marks a missing name and a phone that is not one", () => {
    expect(buildRequest("collector", draft({ name: " a ", phone: "" }), options)).toEqual({
      errors: { name: "Escribe tu nombre.", phone: "Escribe un teléfono o WhatsApp." },
    });
    for (const phone of ["300", "abc1234567", "(--) ---"]) {
      const out = buildRequest("collector", draft({ phone }), options);
      expect("errors" in out && out.errors.phone).toBeTruthy();
    }
  });

  it("refuses an institution that is no longer in the list", () => {
    const out = buildRequest("collector", draft({ host_id: "gone" }), options);
    expect("errors" in out && out.errors.host_id).toBeTruthy();
  });
});

describe("store requests", () => {
  it("sends the store, where it is, and its bank account", () => {
    expect(buildRequest("merchant", store(), options)).toEqual({
      body: {
        kind: "merchant",
        name: "Ana Pérez",
        phone: "+57 300 123 4567",
        host_id: "itm",
        store_name: "Café del bloque 7",
        nit: "900.123.456-7",
        site_id: "robledo",
        place: "Bloque 7, primer piso",
        hours: undefined,
        offer: "Café y empanadas",
        bank: {
          bank: "Bancolombia",
          account_type: "ahorros",
          number: "123-456789-01",
          holder_name: "Ana Pérez",
          holder_id_type: "CC",
          holder_id: "1.017.555.444",
        },
      },
    });
  });

  it("needs the store's name, its NIT and its institution", () => {
    const out = buildRequest("merchant", store({ store_name: " ", nit: "1-", host_id: null, site_id: null }), options);
    expect("errors" in out && Object.keys(out.errors).sort()).toEqual(["host_id", "nit", "store_name"]);
  });

  it("the site is optional, and must be of the chosen institution", () => {
    const without = buildRequest("merchant", store({ site_id: null }), options);
    expect("body" in without && without.body.site_id).toBeNull();
    const wrong = buildRequest("merchant", store({ host_id: "udea", site_id: "robledo" }), options);
    expect("errors" in wrong && wrong.errors.site_id).toBeTruthy();
  });

  it("requires the bank account when the server takes them", () => {
    const out = buildRequest("merchant", store({ bank: emptyDraft().bank }), options);
    expect("errors" in out && Object.keys(out.errors).sort()).toEqual([
      "account_type",
      "bank",
      "holder_id",
      "holder_id_type",
      "holder_name",
      "number",
    ]);
  });

  it("without the server's bank key, asks nothing and sends no account", () => {
    const out = buildRequest("merchant", store({ bank: emptyDraft().bank }), noBank);
    expect("body" in out && "bank" in out.body).toBe(false);
    const typed = buildRequest("merchant", store(), noBank);
    expect("body" in typed && "bank" in typed.body).toBe(false);
  });
});

describe("buildBank", () => {
  it("checks the account like the API: digits and letters count, dots and dashes do not", () => {
    expect("bank" in buildBank(account)).toBe(true);
    const short = buildBank({ ...account, number: "1-2-3", holder_id: "1.2" });
    expect("errors" in short && Object.keys(short.errors).sort()).toEqual(["holder_id", "number"]);
  });
});

describe("firstErrorField", () => {
  it("is the first mistake on screen", () => {
    expect(firstErrorField({ number: "x", phone: "y" }, REQUEST_FIELD_ORDER)).toBe("phone");
    expect(firstErrorField({}, REQUEST_FIELD_ORDER)).toBeNull();
  });
});

describe("requestErrorMessage", () => {
  const pydantic = (loc: (string | number)[], msg = "String should have at least 2 characters") =>
    new ApiError(422, JSON.stringify([{ type: "string_too_short", loc, msg, input: "a" }]));

  it("409: a request already waiting, or the part already given", () => {
    const pending = new ApiError(409, "you already have a pending request", "conflict");
    expect(requestErrorMessage(pending, "collector").message).toMatch(/como recolector en revisión/);
    expect(requestErrorMessage(pending, "merchant").message).toMatch(/como comercio en revisión/);
    const has = new ApiError(409, "you already have this part", "conflict");
    expect(requestErrorMessage(has, "collector").message).toBe("Ya eres recolector de Zyrcle.");
    expect(requestErrorMessage(has, "merchant").message).toBe("Ya tienes un comercio en Zyrcle.");
  });

  it("422 from pydantic: says which field, also inside the bank account", () => {
    expect(requestErrorMessage(pydantic(["body", "phone"]))).toEqual({
      message: "Revisa «Teléfono o WhatsApp».",
      field: "phone",
    });
    expect(requestErrorMessage(pydantic(["body", "bank", "number"]))).toEqual({
      message: "Revisa «Número de cuenta».",
      field: "number",
    });
    expect(requestErrorMessage(pydantic(["body", "nit"])).field).toBe("nit");
    // The PUT of a merchant's account has no "bank" wrapper.
    expect(requestErrorMessage(pydantic(["body", "holder_id"])).field).toBe("holder_id");
  });

  it("422 from the API's own checks", () => {
    expect(requestErrorMessage(new ApiError(422, "the bank account is needed", "invalid"))).toEqual({
      message: "Falta la cuenta para recibir pesos.",
      field: "bank",
    });
    expect(requestErrorMessage(new ApiError(422, "the site must belong to that institution", "invalid")).field).toBe(
      "site_id",
    );
    // The model's own check comes as pydantic's list, with no field.
    const model = pydantic(["body"], "Value error, a store needs its name, its NIT and its campus");
    expect(requestErrorMessage(model)).toEqual({ message: "La tienda necesita su nombre, su NIT y su institución." });
    expect(requestErrorMessage(pydantic(["body"], "Value error, something new")).message).toBe(
      "Revisa los datos e intenta de nuevo.",
    );
  });

  it("429, no connection, and anything else", () => {
    expect(requestErrorMessage(new ApiError(429, TOO_FAST, "rate_limited")).message).toBe(TOO_FAST);
    expect(requestErrorMessage(new ApiError(0, "No hay conexión con el servidor de Zyrcle.")).message).toBe(
      "No hay conexión con el servidor de Zyrcle.",
    );
    expect(requestErrorMessage(new ApiError(404, "unknown host", "not_found")).field).toBe("host_id");
    expect(requestErrorMessage(new Error("boom")).message).toBe("Algo salió mal. Intenta de nuevo.");
    expect(requestErrorMessage(new ApiError(500, "Internal Server Error")).message).toBe(
      "No pudimos enviarlo. Intenta de nuevo.",
    );
  });
});
