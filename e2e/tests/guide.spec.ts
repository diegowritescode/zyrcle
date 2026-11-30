/**
 * Everyone finds their part (ADR 0051): a visitor finds the guide and the app from the landing, an
 * old "Próximamente" link lands on its section, and an admin who adds an operator sees that the new
 * operator was told by email, while the bar shows the console only once someone is signed in to it.
 */
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { API, Errors, STATE, WEB, emailCode, openPage, ops, overflow, sleep } from "./helpers";

const APK = "https://github.com/diegowritescode/zyrcle/releases/latest/download/zyrcle.apk";

test.describe.configure({ mode: "serial" });

const errors = new Errors();
let visitor: Page;
let desk: Page;
const admin = `admin-guia-${Date.now().toString(36)}@zyrcle.test`;
const newcomer = `nuevo-guia-${Date.now().toString(36)}@zyrcle.test`;

test.beforeAll(async ({ browser }) => {
  visitor = await openPage(browser, errors, "visitor", true);
  desk = await openPage(browser, errors, "desk");
  const r = await fetch(`${API}/v1/operator/operators`, { method: "POST", headers: ops(), body: JSON.stringify({ email: admin, name: "Admin Guía", role: "admin" }) });
  expect(r.status).toBe(201);
});

test.afterEach(() => {
  expect(errors.list, "browser errors").toEqual([]);
});

test("a visitor goes from the landing to the guide and finds the app", async () => {
  await visitor.goto(`${WEB}/`, { waitUntil: "domcontentloaded" });
  await visitor.locator(".landing .nav").getByRole("link", { name: "Guía" }).click();
  await expect(visitor).toHaveURL(`${WEB}/guia`);
  await expect(visitor.getByRole("heading", { level: 1 })).toContainText("Qué hace cada quien");
  for (const id of ["participantes", "instalar", "recolectores", "comercios", "instituciones", "centros", "operadores", "verificar", "correos"]) {
    await expect(visitor.locator(`section#${id}`)).toHaveCount(1);
  }
  const downloads = visitor.getByRole("link", { name: "Descargar la app" });
  await expect(downloads.first()).toHaveAttribute("href", APK);
  expect(await overflow(visitor)).toBe(0);
  // A visitor's bar holds nobody's console.
  await visitor.getByRole("button", { name: "Abrir menú" }).click();
  await expect(visitor.getByRole("link", { name: "Consola", exact: true })).toHaveCount(0);
});

test("the hackathon's coming-soon addresses land on their section", async () => {
  await visitor.goto(`${WEB}/collectors`, { waitUntil: "networkidle" });
  await expect(visitor).toHaveURL(`${WEB}/guia#recolectores`);
  await expect(visitor.locator("section#recolectores")).toBeInViewport();
});

test("an admin adds an operator, sees they were told, and the bar shows the console", async () => {
  await desk.goto(`${WEB}/console`, { waitUntil: "networkidle" });
  await expect(desk.locator("nav").getByRole("link", { name: "Consola", exact: true })).toHaveCount(0);
  await desk.getByLabel("Correo").fill(admin);
  await desk.getByRole("button", { name: "Enviarme un código" }).click();
  await desk.getByRole("textbox", { name: "Código" }).fill(await emailCode(admin));
  await desk.getByRole("button", { name: "Entrar" }).click();
  await expect(desk.locator("nav").getByRole("link", { name: "Consola", exact: true })).toBeVisible();

  await desk.getByRole("tab", { name: "Operadores" }).click();
  await desk.locator("#op-new-email").fill(newcomer);
  await desk.locator("#op-new-name").fill("Nuevo");
  await desk.getByRole("button", { name: "Agregar", exact: true }).click();
  await expect(desk.getByText("Le avisamos por correo, con el enlace y cómo entrar.")).toBeVisible();

  // The welcome is in the outbox's log, with the console's link.
  let log = "";
  for (let i = 0; i < 40 && !log.includes(`email to ${newcomer}: Ya tienes acceso a la consola de Zyrcle`); i++) {
    await sleep(250);
    log = readFileSync(`${STATE}/api.log`, "utf8");
  }
  expect(log).toContain(`email to ${newcomer}: Ya tienes acceso a la consola de Zyrcle`);
  expect(log.slice(log.indexOf(`email to ${newcomer}:`))).toContain("/console");
});
