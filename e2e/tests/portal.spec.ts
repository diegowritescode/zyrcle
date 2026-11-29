/**
 * The collection center portal (ADR 0048), after the journey: the operator gives the center's scale
 * keeper an account, they register a purchase from a phone with a photo of the ticket, the operator
 * accepts it in the console, and the center sees where it is.
 *
 * Runs after journey.spec.ts, which records the center "Centro de acopio La 80", makes Campus Norte
 * sell to it and prints bag labels.
 */
import { expect, test, type Page } from "@playwright/test";
import { API, Errors, WEB, emailCode, openPage, ops, overflow, sql } from "./helpers";

const PNG_1X1 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const CENTER = "Centro de acopio La 80";

test.describe.configure({ mode: "serial" });

const errors = new Errors();
let desk: Page;
let scale: Page;
let bagCode: string;
const operatorEmail = `ana-${Date.now().toString(36)}@zyrcle.test`;
const staffEmail = `bascula-${Date.now().toString(36)}@acopio.test`;

test.beforeAll(async ({ browser }) => {
  desk = await openPage(browser, errors, "desk");
  scale = await openPage(browser, errors, "scale", true);
  const r = await fetch(`${API}/v1/operator/operators`, { method: "POST", headers: ops(), body: JSON.stringify({ email: operatorEmail, name: "Ana", role: "admin" }) });
  expect(r.status).toBe(201);
  // A bag the collector filled at Campus Norte and sealed. The journey already walks a collection on
  // the phone; here the database gets one more, so the portal has something to buy.
  const [row] = await sql<{ code: string }>(`
    WITH last AS (SELECT container_id, collector_id FROM collection WHERE state = 'closed' ORDER BY created_at DESC LIMIT 1),
         c AS (INSERT INTO collection (id, container_id, collector_id, state, final_g, expected_g, created_at, updated_at, last_activity_at, closed_at)
               SELECT gen_random_uuid(), container_id, collector_id, 'closed', 480, 480, now(), now(), now(), now() FROM last RETURNING id),
         b AS (UPDATE bag SET status = 'sealed', grams = 480, sealed_at = now()
               WHERE id = (SELECT id FROM bag WHERE status = 'open' AND material = 'pet' ORDER BY created_at LIMIT 1) RETURNING id, code),
         f AS (INSERT INTO collection_fill (id, collection_id, bag_id, material, start_g, end_g, grams, started_at, done_at)
               SELECT gen_random_uuid(), c.id, b.id, 'pet', 980, 500, 480, now(), now() FROM c, b)
    SELECT code FROM b`);
  expect(row?.code).toBeTruthy();
  bagCode = row.code;
});

test.afterEach(() => {
  expect(errors.list, "browser errors").toEqual([]);
});

test("the operator gives the center's scale keeper an account", async () => {
  await desk.goto(`${WEB}/console`, { waitUntil: "networkidle" });
  await desk.getByLabel("Correo").fill(operatorEmail);
  await desk.getByRole("button", { name: "Enviarme un código" }).click();
  await desk.getByRole("textbox", { name: "Código" }).fill(await emailCode(operatorEmail));
  await desk.getByRole("button", { name: "Entrar" }).click();
  await desk.getByRole("tab", { name: "Precios" }).click();
  const card = desk.locator("div.rounded-xl", { hasText: CENTER }).filter({ hasText: "Personal que registra compras" }).first();
  await card.getByLabel("Nombre", { exact: true }).fill("Marta Báscula");
  await card.getByLabel("Correo", { exact: true }).fill(staffEmail);
  await card.getByRole("button", { name: "Agregar persona" }).click();
  await expect(desk.getByText(/Marta Báscula ya puede entrar al portal/)).toBeVisible();
});

test("the scale keeper registers a purchase from a phone with a photo of the ticket", async () => {
  await scale.goto(`${WEB}/center`, { waitUntil: "networkidle" });
  await scale.getByLabel("Correo").fill(staffEmail);
  await scale.getByRole("button", { name: "Enviarme un código" }).click();
  await expect(scale.getByText(/le llegó un código/)).toBeVisible();
  await scale.getByRole("textbox", { name: "Código" }).fill(await emailCode(staffEmail));
  await scale.getByRole("button", { name: "Entrar" }).click();
  await expect(scale.getByText(`Hola, Marta Báscula · ${CENTER}`)).toBeVisible();

  // The bag is offered by code and material; Zyrcle's weight is nowhere on the page.
  await scale.getByRole("checkbox", { name: `Bolsa ${bagCode}` }).click();
  expect(await scale.locator("main").innerText()).not.toMatch(/480 g|0,48 kg/);
  await scale.getByLabel(`Peso en tu báscula (kg)`).fill("0,47");
  await scale.getByLabel("Pagado ($)").fill("850");
  await scale.getByLabel("Número del tiquete").fill("LA80-2207");
  await scale.getByLabel("Foto del tiquete").setInputFiles({ name: "tiquete.png", mimeType: "image/png", buffer: Buffer.from(PNG_1X1, "base64") });
  await scale.getByRole("button", { name: "Enviar a Zyrcle" }).click();
  await expect(scale.getByText("Zyrcle la está revisando")).toBeVisible();
  await expect(scale.getByText("Tiquete LA80-2207", { exact: false })).toBeVisible();
  expect(await overflow(scale)).toBe(0);
});

test("the operator sees both scales side by side, accepts, and the center sees it accepted", async () => {
  await desk.getByRole("tab", { name: "Ventas" }).click();
  await expect(desk.getByRole("heading", { name: "Compras enviadas por los centros" })).toBeVisible();
  const card = desk.locator("div.rounded-xl", { hasText: "LA80-2207" }).first();
  await expect(card.getByRole("cell", { name: "470 g" })).toBeVisible();
  await expect(card.getByText(/480 g \(-10 g\)/)).toBeVisible();
  await card.getByRole("button", { name: "Ver la foto del tiquete" }).click();
  await expect(card.getByRole("img", { name: "Tiquete LA80-2207" })).toBeVisible();
  await card.getByRole("button", { name: "Aceptar y registrar la venta" }).click();
  await expect(desk.getByText("Venta registrada. Confírmala cuando veas el pago en el banco.")).toBeVisible();
  const sales = await (await fetch(`${API}/v1/operator/sales`, { headers: ops() })).json();
  const sale = sales.find((s: { ticket_ref: string }) => s.ticket_ref === "LA80-2207");
  expect(sale).toMatchObject({ buyer: CENTER, status: "recorded", total_cop: 850 });
  expect(sale.center_id).toBeTruthy();

  await scale.reload({ waitUntil: "networkidle" });
  await expect(scale.getByText("Aceptada, falta el pago en el banco")).toBeVisible();
});
