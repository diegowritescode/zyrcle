/**
 * Asking for a part (ADR 0052): a new phone sees the first screen, asks to collect, an admin
 * approves the request in the console, and the phone gets "Abrir recolección". A collection center
 * asks from the web and gets its portal account.
 *
 * The stack runs without the bank key, so no form asks for a bank account (the API's tests cover
 * that path).
 */
import { expect, test, type Page } from "@playwright/test";
import { API, Errors, MOB, WEB, emailCode, openPage, ops, overflow, sql } from "./helpers";

test.describe.configure({ mode: "serial" });

const errors = new Errors();
let phone: Page;
let desk: Page;
const stamp = Date.now().toString(36);
const adminEmail = `admin-${stamp}@zyrcle.test`;
const collectorName = `Camila ${stamp}`;
const centerName = `Reciclajes La 33 ${stamp}`;
const centerEmail = `bascula-${stamp}@acopio.test`;

test.beforeAll(async ({ browser }) => {
  // A phone that never saw the first screen: no skipFirstScreen here.
  phone = await openPage(browser, errors, "new phone", true);
  desk = await openPage(browser, errors, "desk");
  const r = await fetch(`${API}/v1/operator/operators`, {
    method: "POST",
    headers: ops(),
    body: JSON.stringify({ email: adminEmail, name: "Admin", role: "admin" }),
  });
  expect(r.status).toBe(201);
});

test.afterEach(() => {
  expect(errors.list, "browser errors").toEqual([]);
});

async function signInToConsole() {
  await desk.goto(`${WEB}/console`, { waitUntil: "networkidle" });
  await desk.getByLabel("Correo").fill(adminEmail);
  await desk.getByRole("button", { name: "Enviarme un código" }).click();
  await desk.getByRole("textbox", { name: "Código" }).fill(await emailCode(adminEmail));
  await desk.getByRole("button", { name: "Entrar" }).click();
  await expect(desk.getByRole("tab", { name: /Solicitudes/ })).toBeVisible();
}

async function approve(who: string) {
  // As the operator opening the console after the email: the list loads fresh, without waiting for
  // its 30-second refresh.
  await desk.goto(`${WEB}/console`, { waitUntil: "networkidle" });
  await desk.getByRole("tab", { name: /Solicitudes/ }).click();
  const card = desk.getByRole("article", { name: new RegExp(`: ${who}$`) });
  await card.getByRole("button", { name: "Aprobar" }).click();
  const dialog = desk.getByRole("dialog");
  await dialog.getByRole("button", { name: "Aprobar" }).click();
  await expect(dialog).toBeHidden();
}

test("a new phone is asked what it came for, and asks to collect", async () => {
  await phone.goto(`${MOB}/`, { waitUntil: "networkidle" });
  await expect(phone.getByText("¿Qué quieres hacer en Zyrcle?")).toBeVisible({ timeout: 20_000 });
  expect(await overflow(phone)).toBe(0);
  await phone.getByRole("checkbox", { name: "Recolectar" }).click();
  await phone.getByRole("button", { name: "Continuar" }).click();

  await phone.getByLabel("Tu nombre").fill(collectorName);
  await phone.getByLabel("Teléfono o WhatsApp").fill("300 123 4567");
  await phone.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(phone.getByText("Recibimos tu solicitud.")).toBeVisible();
  expect(await overflow(phone)).toBe(0);

  const [row] = await sql<{ status: string; phone: string }>(
    `SELECT status, phone FROM role_request WHERE name = '${collectorName}'`,
  );
  expect(row).toEqual({ status: "pending", phone: "3001234567" });
});

test("an admin approves it in the console, and the phone can collect", async () => {
  await signInToConsole();
  await approve(collectorName);
  const [row] = await sql<{ status: string }>(`SELECT status FROM role_request WHERE name = '${collectorName}'`);
  expect(row.status).toBe("approved");

  await phone.goto(`${MOB}/account`, { waitUntil: "networkidle" });
  await expect(phone.getByText("Abrir recolección")).toBeVisible({ timeout: 15_000 });
  await expect(phone.getByRole("button", { name: "Quiero recolectar" })).toHaveCount(0);
  // Seen once: back on Inicio, the first screen does not come back.
  await phone.goto(`${MOB}/`, { waitUntil: "networkidle" });
  await expect(phone.getByText("¿Qué quieres hacer en Zyrcle?")).toHaveCount(0);
});

test("a collection center asks from the web and gets its portal account", async ({ browser }) => {
  const visitor = await openPage(browser, errors, "center visitor", true);
  await visitor.goto(`${WEB}/solicitud/centro`, { waitUntil: "networkidle" });
  await visitor.getByLabel("Nombre del centro").fill(centerName);
  await visitor.getByLabel("Tu nombre").fill("Jorge Ríos");
  await visitor.getByLabel("Correo").fill(centerEmail);
  await visitor.getByLabel("Teléfono o WhatsApp").fill("3105556677");
  await visitor.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(visitor.getByText("Recibimos tu solicitud.")).toBeVisible();
  expect(await overflow(visitor)).toBe(0);

  await approve(centerName);
  const [user] = await sql<{ active: boolean }>(`SELECT active FROM center_user WHERE email = '${centerEmail}'`);
  expect(user?.active).toBe(true);
});
