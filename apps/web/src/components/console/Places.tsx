import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MATERIALS, dateTime, hourLabel, pesos, shortHex } from "@zyrcle/client";
import { Banknote, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { HostPayout, HostRow, OperatorAccount, PayoutMode, SiteRow } from "@/console/api";
import { useConsole } from "@/console/context";
import { Empty, Loading, Section } from "./shared";
import { failed } from "@/console/format";
import { consoleErrorText } from "@/console/errors";
import { toldPaid, toldWhom } from "@/console/told";
import { BankAccount } from "./BankAccount";

const KIND: Record<HostRow["kind"], string> = {
    university: "Universidad",
    residential: "Conjunto residencial",
    business: "Empresa",
    public: "Entidad pública",
};

/** Hosts (with where their share is paid) and their sites (docs/adr/0011, 0013). */
export function Places() {
    return (
        <div className="space-y-6">
            <Hosts />
            <Sites />
        </div>
    );
}

function Hosts() {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const list = useQuery({ queryKey: ["op", "hosts"], queryFn: api.hosts });
    const [name, setName] = useState("");
    const [kind, setKind] = useState<HostRow["kind"]>("university");

    const create = async () => {
        try {
            await api.createHost(name.trim(), kind);
            setName("");
            await queryClient.invalidateQueries({ queryKey: ["op", "hosts"] });
        } catch (e) {
            failed(e);
        }
    };

    return (
        <Section
            title="Anfitriones"
            description="La institución que presta sus sedes. Recibe el 10 % de cada venta: en pesos, por transferencia a su cuenta bancaria, o en ZYR, en la cuenta en Zyrcle de su tienda"
        >
            <form
                className="flex flex-wrap items-end gap-2 mb-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (name.trim()) create();
                }}
            >
                <div className="space-y-1">
                    <Label htmlFor="host-name">Nombre</Label>
                    <Input id="host-name" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="space-y-1">
                    <Label>Tipo</Label>
                    <Select value={kind} onValueChange={(v) => setKind(v as HostRow["kind"])}>
                        <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            {Object.entries(KIND).map(([k, label]) => (
                                <SelectItem key={k} value={k}>{label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <Button type="submit" disabled={!name.trim()}>Agregar anfitrión</Button>
            </form>
            {!list.data ? <Loading /> : list.data.length === 0 ? <Empty>No hay anfitriones.</Empty> : (
                <div className="space-y-3">
                    {list.data.map((h) => (
                        <HostRowEditor key={h.id} host={h} />
                    ))}
                </div>
            )}
        </Section>
    );
}

const PAYOUT_MODE: Record<PayoutMode, string> = {
    transfer: "Transferencia bancaria",
    account: "A una cuenta en Zyrcle",
};
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

function HostRowEditor({ host }: { host: HostRow }) {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const saved = host.payout_mode ?? "account";
    const [mode, setMode] = useState<PayoutMode>(saved);
    const [address, setAddress] = useState(host.payout_address ?? "");
    const trimmed = address.trim();
    const addressChanged = trimmed !== (host.payout_address ?? "");
    const changed = mode !== saved || addressChanged;
    const problem = trimmed !== "" && !ADDRESS.test(trimmed) ? "Esa dirección no es válida." : mode === "account" && !trimmed ? "Para recibir en una cuenta, pon su dirección." : null;
    const save = async () => {
        try {
            await api.setHostPayout(host.id, mode, addressChanged ? trimmed || null : undefined);
            toast.success(
                mode === "transfer"
                    ? `${host.name} recibe por transferencia: su parte espera en custodia hasta que le pagues`
                    : `${host.name} recibe en ${shortHex(trimmed)}: sus partes pendientes se pagan ahora`,
            );
            await queryClient.invalidateQueries({ queryKey: ["op", "hosts"] });
            await queryClient.invalidateQueries({ queryKey: ["op", "host-payouts", host.id] });
        } catch (e) {
            toast.error(consoleErrorText(e));
        }
    };
    return (
        <div className="rounded-xl border border-gray-100 p-4 space-y-3">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-end">
                <div className="flex-1 min-w-0">
                    <p className="font-semibold text-eco-forest">{host.name}</p>
                    <p className="text-xs text-eco-forest/60">{KIND[host.kind]}</p>
                </div>
                <div className="space-y-1 lg:w-60">
                    <Label>Cómo recibe su 10 %</Label>
                    <Select value={mode} onValueChange={(v) => setMode(v as PayoutMode)}>
                        <SelectTrigger aria-label={`Cómo recibe su 10 %: ${host.name}`}>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {(Object.keys(PAYOUT_MODE) as PayoutMode[]).map((m) => (
                                <SelectItem key={m} value={m}>
                                    {PAYOUT_MODE[m]}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-1 lg:w-96">
                    <Label htmlFor={`addr-${host.id}`}>Dirección de pago (ZyrcleChain)</Label>
                    <Input
                        id={`addr-${host.id}`}
                        placeholder={mode === "account" ? "0x… la cuenta de su tienda" : "0x… solo si recibe en una cuenta"}
                        value={address}
                        onChange={(e) => {
                            setAddress(e.target.value);
                            // Writing an address means being paid there, as the API reads it too.
                            if (e.target.value.trim()) setMode("account");
                        }}
                    />
                </div>
                <Button variant="outline" disabled={!changed || problem !== null} onClick={save}>
                    Guardar
                </Button>
            </div>
            {changed && problem && <p className="text-xs text-amber-800">{problem}</p>}
            <HostPayouts host={host} />
        </div>
    );
}

const PAYOUT_STATUS: Record<HostPayout["status"], string> = { pending: "Por transferir", settled: "Transferido", refunded: "Devuelto" };

/** What Zyrcle owes an institution paid in pesos, its bank account and its payouts (docs/adr/0052). */
function HostPayouts({ host }: { host: HostRow }) {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const data = useQuery({ queryKey: ["op", "host-payouts", host.id], queryFn: () => api.hostPayouts(host.id), refetchInterval: 30_000 });
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const p = data.data;
    if (data.isError) return <p className="text-xs text-red-700">No pudimos cargar lo que se le debe ni su cuenta bancaria.</p>;
    if (!p) return <p className="text-xs text-eco-forest/50">Cargando sus pagos…</p>;

    // Null only without the custody key, when the panel does not show an amount.
    const owed = p.owed_cop ?? 0;
    const pending = p.payouts.find((x) => x.status === "pending");
    const done = p.payouts.filter((x) => x.status !== "pending").slice(0, 5);
    const why =
        p.payout_mode !== "transfer"
            ? "Para pagarle aquí, cambia cómo recibe a transferencia."
            : !p.bank
              ? "Primero registra su cuenta bancaria."
              : pending
                ? "Hay un pago pendiente: registra la transferencia o devuélvelo."
                : owed <= 0
                  ? "Por ahora no se le debe nada."
                  : null;

    const start = async () => {
        setConfirming(false);
        setBusy(true);
        try {
            const out = await api.startHostPayout(host.id);
            toast.success(`Pago de ${pesos(out.amount_cop)} iniciado`, { description: "Ahora transfiérele los pesos a su cuenta y registra la referencia del banco." });
            await queryClient.invalidateQueries({ queryKey: ["op", "host-payouts", host.id] });
        } catch (e) {
            toast.error(consoleErrorText(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="rounded-lg bg-eco-forest/5 p-3 sm:p-4 space-y-3">
            <p className="text-sm font-semibold text-eco-forest">Su 10 %</p>
            {p.payout_mode === "account" && (
                <p className="text-sm text-eco-forest/70">
                    {p.payout_address ? `Lo recibe en ZYR, en la cuenta ${shortHex(p.payout_address)}.` : "Sin dirección de pago: su parte espera hasta que pongas una."}
                </p>
            )}
            {p.payout_mode === "transfer" && !p.custody && (
                <p className="text-sm rounded-lg bg-amber-50 text-amber-900 px-3 py-2">
                    El servidor no tiene la llave de custodia. Sin ella, la parte de las instituciones que reciben por transferencia espera en las ventas, y aquí no se puede saber
                    cuánto se le debe. Se paga cuando la llave esté puesta.
                </p>
            )}
            {p.custody && (p.payout_mode === "transfer" || owed > 0) && (
                <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                    <div>
                        <p className="text-xs font-medium text-eco-forest/70">Le debemos</p>
                        <p className="text-2xl font-bold text-eco-forest">{pesos(owed)}</p>
                    </div>
                    <Button disabled={busy || why !== null} onClick={() => setConfirming(true)}>
                        <Banknote className="h-4 w-4 mr-1" /> Pagar ahora
                    </Button>
                    {why && <p className="text-xs text-eco-forest/60 basis-full">{why}</p>}
                </div>
            )}
            {pending && <PendingPayout payout={pending} hostId={host.id} />}
            <BankAccount owner="host" ownerId={host.id} ownerName={host.name} view={p.bank} />
            {done.length > 0 && (
                <ul className="space-y-1 border-t border-eco-forest/10 pt-2 text-xs text-eco-forest/70">
                    {done.map((x) => (
                        <li key={x.id} className="break-words">
                            {dateTime(x.updated_at)} · {pesos(x.amount_cop)} · {PAYOUT_STATUS[x.status]}
                            {x.bank_ref && ` · ref. ${x.bank_ref}`}
                            {x.decided_by && ` · ${x.decided_by}`}
                        </li>
                    ))}
                </ul>
            )}
            <AlertDialog open={confirming} onOpenChange={setConfirming}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Pagarle {pesos(owed)} a {host.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            La custodia cambia esos ZYR por pesos en la Tesorería. Después le transfieres los pesos a su cuenta bancaria y registras aquí la referencia del banco; con eso se le
                            avisa por correo.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={start}>Pagar ahora</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

function PendingPayout({ payout, hostId }: { payout: HostPayout; hostId: string }) {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const [ref, setRef] = useState("");
    const [busy, setBusy] = useState(false);
    const decide = async (settle: boolean) => {
        setBusy(true);
        try {
            if (settle) {
                const out = await api.settleHostPayout(payout.id, ref.trim());
                const told = toldPaid(out.notified);
                (told.told ? toast.success : toast.warning)(`Transferencia de ${pesos(payout.amount_cop)} registrada`, { description: told.text });
            } else {
                await api.refundHostPayout(payout.id);
                toast.success("Devuelto: esos ZYR vuelven a la custodia y se le deben otra vez");
            }
            await queryClient.invalidateQueries({ queryKey: ["op", "host-payouts", hostId] });
        } catch (e) {
            toast.error(consoleErrorText(e));
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className="rounded-lg border border-amber-200 bg-white p-3 space-y-2">
            <p className="text-sm">
                <span className="font-semibold">Pago pendiente de {pesos(payout.amount_cop)}</span>
                <span className="text-eco-forest/60">
                    {" "}
                    · {dateTime(payout.created_at)}
                    {payout.created_by && ` · lo inició ${payout.created_by}`}
                </span>
            </p>
            <p className="text-xs text-eco-forest/70">Transfiérele los pesos a la cuenta de abajo y registra la referencia del banco. Si no se puede transferir, devuélvelo.</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="space-y-1">
                    <Label htmlFor={`hp-ref-${payout.id}`}>Referencia de la transferencia</Label>
                    <Input id={`hp-ref-${payout.id}`} maxLength={100} value={ref} onChange={(e) => setRef(e.target.value)} />
                </div>
                <Button disabled={busy || !ref.trim()} onClick={() => decide(true)}>
                    <Banknote className="h-4 w-4 mr-1" /> Registrar transferencia
                </Button>
                <Button variant="outline" disabled={busy} onClick={() => decide(false)}>
                    <Undo2 className="h-4 w-4 mr-1" /> Devolver
                </Button>
            </div>
        </div>
    );
}

function Sites() {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const sites = useQuery({ queryKey: ["op", "sites"], queryFn: api.sites });
    const hosts = useQuery({ queryKey: ["op", "hosts"], queryFn: api.hosts });
    const [hostId, setHostId] = useState<string>("");
    const [name, setName] = useState("");

    const create = async () => {
        try {
            await api.createSite(hostId, name.trim());
            setName("");
            await queryClient.invalidateQueries({ queryKey: ["op", "sites"] });
        } catch (e) {
            failed(e);
        }
    };

    return (
        <Section title="Sedes" description="Cada sede tiene su horario y cupos por contenedor y hora">
            <form
                className="flex flex-wrap items-end gap-2 mb-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (hostId && name.trim()) create();
                }}
            >
                <div className="space-y-1">
                    <Label>Anfitrión</Label>
                    <Select value={hostId} onValueChange={setHostId}>
                        <SelectTrigger className="w-56"><SelectValue placeholder="Elige uno" /></SelectTrigger>
                        <SelectContent>
                            {(hosts.data ?? []).map((h) => (
                                <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-1">
                    <Label htmlFor="site-name">Nombre de la sede</Label>
                    <Input id="site-name" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <Button type="submit" disabled={!hostId || !name.trim()}>Agregar sede</Button>
            </form>
            {!sites.data ? <Loading /> : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Sede</TableHead>
                            <TableHead>Abre</TableHead>
                            <TableHead>Cierra</TableHead>
                            <TableHead>Cupos por hora</TableHead>
                            <TableHead />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sites.data.map((s) => (
                            <ScheduleRow key={s.id} site={s} />
                        ))}
                    </TableBody>
                </Table>
            )}
        </Section>
    );
}

function ScheduleRow({ site }: { site: SiteRow }) {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const [opens, setOpens] = useState(site.opens_hour);
    const [closes, setCloses] = useState(site.closes_hour);
    const [capacity, setCapacity] = useState(site.slot_capacity);
    const changed = opens !== site.opens_hour || closes !== site.closes_hour || capacity !== site.slot_capacity;
    const save = async () => {
        try {
            await api.setSchedule(site.id, opens, closes, capacity);
            toast.success(`Horario de ${site.name}: ${hourLabel(opens)} a ${hourLabel(closes)}`);
            await queryClient.invalidateQueries({ queryKey: ["op", "sites"] });
        } catch (e) {
            failed(e);
        }
    };
    return (
        <TableRow>
            <TableCell>
                <p className="font-medium">{site.name}</p>
                <p className="text-xs text-eco-forest/60">{site.host_name}</p>
            </TableCell>
            <TableCell><Input type="number" min={0} max={23} className="w-20" value={opens} onChange={(e) => setOpens(Number(e.target.value))} aria-label="Hora de apertura" /></TableCell>
            <TableCell><Input type="number" min={1} max={24} className="w-20" value={closes} onChange={(e) => setCloses(Number(e.target.value))} aria-label="Hora de cierre" /></TableCell>
            <TableCell><Input type="number" min={1} className="w-24" value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} aria-label="Cupos por hora" /></TableCell>
            <TableCell className="text-right"><Button size="sm" variant="outline" disabled={!changed || opens >= closes} onClick={save}>Guardar</Button></TableCell>
        </TableRow>
    );
}

/** Reference prices that size the advances (architecture, section 8). */
export function Prices() {
    const { api } = useConsole();
    const list = useQuery({ queryKey: ["op", "prices"], queryFn: api.prices });
    return (
        <Section title="Precios de referencia" description="Con ellos se calcula el anticipo: un porcentaje del precio por kilo. La venta real reparte lo que pagó el comprador">
            {!list.data ? <Loading /> : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Material</TableHead>
                            <TableHead>Precio por kilo</TableHead>
                            <TableHead />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {list.data.map((p) => (
                            <PriceRow key={p.material} material={p.material} price={p.cop_per_kg} />
                        ))}
                    </TableBody>
                </Table>
            )}
        </Section>
    );
}

function PriceRow({ material, price }: { material: string; price: number | null }) {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const [value, setValue] = useState(price === null ? "" : String(price));
    const save = async () => {
        try {
            await api.setPrice(material, Number(value));
            toast.success(`${MATERIALS[material] ?? material}: ${pesos(Number(value))} por kilo`);
            await queryClient.invalidateQueries({ queryKey: ["op", "prices"] });
        } catch (e) {
            failed(e);
        }
    };
    return (
        <TableRow>
            <TableCell className="font-medium">{MATERIALS[material] ?? material}</TableCell>
            <TableCell><Input type="number" min={0} className="w-32" value={value} onChange={(e) => setValue(e.target.value)} aria-label={`Precio de ${material}`} /></TableCell>
            <TableCell className="text-right"><Button size="sm" variant="outline" disabled={value === "" || Number(value) === price} onClick={save}>Guardar</Button></TableCell>
        </TableRow>
    );
}

/** Admins add operators and switch them off (docs/adr/0014). */
export function Operators() {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const list = useQuery({ queryKey: ["op", "operators"], queryFn: api.operators });
    const [email, setEmail] = useState("");
    const [name, setName] = useState("");
    const [role, setRole] = useState<OperatorAccount["role"]>("operator");

    const add = async () => {
        try {
            const row = await api.addOperator(email.trim(), name.trim(), role);
            const told = toldWhom(row.notified, false);
            (told.told ? toast.success : toast.warning)(`${name} ya puede entrar con un código a ${email}`, { description: told.text });
            setEmail("");
            setName("");
            await queryClient.invalidateQueries({ queryKey: ["op", "operators"] });
        } catch (e) {
            failed(e);
        }
    };
    const update = async (o: OperatorAccount, patch: Partial<Pick<OperatorAccount, "role" | "active">>) => {
        try {
            const row = await api.updateOperator(o.id, patch);
            if (patch.active && !o.active) {
                const told = toldWhom(row.notified, false);
                (told.told ? toast.success : toast.warning)(`${o.name} vuelve a tener acceso a la consola`, { description: told.text });
            }
            await queryClient.invalidateQueries({ queryKey: ["op", "operators"] });
        } catch (e) {
            failed(e);
        }
    };

    return (
        <Section title="Operadores" description="Cada acción queda firmada con el correo de quien la hizo">
            <form
                className="flex flex-wrap items-end gap-2 mb-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (email.trim() && name.trim()) add();
                }}
            >
                <div className="space-y-1">
                    <Label htmlFor="op-new-email">Correo</Label>
                    <Input id="op-new-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="space-y-1">
                    <Label htmlFor="op-new-name">Nombre</Label>
                    <Input id="op-new-name" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="space-y-1">
                    <Label>Rol</Label>
                    <Select value={role} onValueChange={(v) => setRole(v as OperatorAccount["role"])}>
                        <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="operator">Operador</SelectItem>
                            <SelectItem value="admin">Administrador</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <Button type="submit" disabled={!email.trim() || !name.trim()}>Agregar</Button>
            </form>
            {!list.data ? <Loading /> : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Nombre</TableHead>
                            <TableHead>Correo</TableHead>
                            <TableHead>Rol</TableHead>
                            <TableHead />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {list.data.map((o) => (
                            <TableRow key={o.id} className={o.active ? "" : "opacity-60"}>
                                <TableCell className="font-medium">{o.name}</TableCell>
                                <TableCell>{o.email}</TableCell>
                                <TableCell>{o.role === "admin" ? "Administrador" : "Operador"}</TableCell>
                                <TableCell className="text-right space-x-2">
                                    <Button size="sm" variant="outline" onClick={() => update(o, { role: o.role === "admin" ? "operator" : "admin" })}>
                                        {o.role === "admin" ? "Quitar admin" : "Hacer admin"}
                                    </Button>
                                    <Button size="sm" variant="outline" onClick={() => update(o, { active: !o.active })}>
                                        {o.active ? "Desactivar" : "Activar"}
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </Section>
    );
}
