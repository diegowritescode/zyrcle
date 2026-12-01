import { Fragment, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { dateTime, type HostKind } from "@zyrcle/client";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { HostRow, OperatorRequest, PayoutMode, SiteRow } from "@/console/api";
import { useConsole } from "@/console/context";
import { consoleErrorText } from "@/console/errors";
import { KIND_LABEL, PAYOUT_LABEL, approveBody, approveProblem, approveStart, toldApproval, type ApproveFields } from "@/console/requests";
import { toldRejection } from "@/console/told";
import { accountHolder, maskedAccount } from "@/lib/bank";
import { Empty, Loading, Section } from "./shared";

const NONE = "none";
const STATUS: Record<OperatorRequest["status"], string> = { pending: "Por revisar", approved: "Aprobada", rejected: "Rechazada" };
const HOST_KIND: Record<HostKind, string> = {
    university: "Universidad",
    residential: "Conjunto residencial",
    business: "Empresa",
    public: "Entidad pública",
};

/** The name a request goes by: the store's, the institution's or the center's, else the person's. */
const titleOf = (r: OperatorRequest) => (r.kind === "merchant" ? r.details.store_name : r.kind === "host" || r.kind === "center" ? r.details.org_name : null) || r.name;

/** Requests for a part (docs/adr/0052): people asking to collect or to sell from the app, and
 * institutions and collection centers from the web. Approving gives the part and sends the welcome
 * of docs/adr/0051; rejecting sends the reason. */
export function Requests() {
    const { api } = useConsole();
    // Every 30 s, and as soon as the operator comes back to the console (from the email that says
    // requests are waiting, for example).
    const list = useQuery({ queryKey: ["op", "requests", "list"], queryFn: () => api.requests(), refetchInterval: 30_000, refetchOnWindowFocus: true });
    const hosts = useQuery({ queryKey: ["op", "hosts"], queryFn: api.hosts });
    const sites = useQuery({ queryKey: ["op", "sites"], queryFn: api.sites });
    const pending = list.data?.filter((r) => r.status === "pending") ?? [];
    const reviewed = list.data?.filter((r) => r.status !== "pending") ?? [];
    const cards = (rows: OperatorRequest[]) => (
        <div className="space-y-3">
            {rows.map((r) => (
                <RequestCard key={r.id} r={r} hosts={hosts.data ?? []} sites={sites.data ?? []} />
            ))}
        </div>
    );

    return (
        <div className="space-y-6">
            <Section
                title="Solicitudes por revisar"
                description="Personas que piden una parte en Zyrcle. Al aprobar, la persona recibe su bienvenida; al rechazar, recibe la razón que escribas"
            >
                {!list.data ? list.isError ? <Empty>No pudimos cargar las solicitudes.</Empty> : <Loading /> : pending.length === 0 ? <Empty>No hay solicitudes por revisar.</Empty> : cards(pending)}
            </Section>
            {reviewed.length > 0 && (
                <Section title="Revisadas" description="Las últimas aprobadas y rechazadas, con quién las revisó">
                    {cards(reviewed)}
                </Section>
            )}
        </div>
    );
}

function RequestCard({ r, hosts, sites }: { r: OperatorRequest; hosts: HostRow[]; sites: SiteRow[] }) {
    const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);
    const d = r.details ?? {};
    const app = r.kind === "collector" || r.kind === "merchant";
    const rows: [string, ReactNode][] = [];
    const add = (label: string, value: ReactNode) => {
        if (value !== null && value !== undefined && value !== "") rows.push([label, value]);
    };

    add(app ? "Quién pide" : "Contacto", r.name);
    add(
        "Teléfono",
        r.phone ? (
            <a className="underline underline-offset-2" href={`tel:${r.phone}`}>
                {r.phone}
            </a>
        ) : null,
    );
    const email = app ? r.account?.email : r.email;
    add(
        "Correo",
        email ? (
            <a className="underline underline-offset-2" href={`mailto:${email}`}>
                {email}
            </a>
        ) : app ? (
            <span className="text-eco-forest/60">Sin correo de respaldo: solo le llegan los avisos de la app</span>
        ) : null,
    );
    if (r.kind === "collector") add("Recolecta para", r.host_name ?? "Cualquier institución");
    if (r.kind === "merchant") {
        add("NIT", d.nit);
        add("Institución", r.host_name);
        add("Sede", d.site_id ? sites.find((s) => s.id === d.site_id)?.name ?? "Una sede que ya no existe" : null);
        add("Dónde queda", d.place);
        add("Horario", d.hours);
        add("Qué vende", d.offer);
    }
    if (r.kind === "host") {
        add("Tipo", d.host_kind ? HOST_KIND[d.host_kind] : null);
        add("Sedes", d.campuses ? <span className="whitespace-pre-line">{d.campuses}</span> : null);
        add("Dirección", d.address);
        add("Cómo recibe su 10 %", d.payout_mode ? PAYOUT_LABEL[d.payout_mode] : null);
    }
    if (r.kind === "center") {
        add("NIT", d.tax_id);
        add("Dirección", d.address);
    }
    if (r.kind === "merchant" || (r.kind === "host" && d.payout_mode === "transfer") || r.bank) {
        add(
            "Cuenta bancaria",
            r.bank ? (
                <>
                    {maskedAccount(r.bank)} <span className="text-eco-forest/70">· {accountHolder(r.bank)}</span>
                </>
            ) : (
                <span className="text-eco-forest/60">Sin cuenta bancaria</span>
            ),
        );
    }
    add("Nota", d.note ? <span className="whitespace-pre-line">{d.note}</span> : null);
    if (r.account) add("Cuenta en Zyrcle", <span className="font-mono text-xs break-all">{r.account.address}</span>);

    return (
        <article aria-label={`${KIND_LABEL[r.kind]}: ${titleOf(r)}`} className="rounded-xl border border-gray-100 p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Badge variant="outline">{KIND_LABEL[r.kind]}</Badge>
                    <p className="font-semibold text-eco-forest break-words min-w-0">{titleOf(r)}</p>
                </div>
                <Badge variant={r.status === "pending" ? "destructive" : "outline"}>{STATUS[r.status]}</Badge>
            </div>
            <p className="text-xs text-eco-forest/60">Pedida {dateTime(r.created_at)}{app ? " desde la app" : " desde la web"}</p>
            <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[11rem_1fr]">
                {rows.map(([label, value]) => (
                    <Fragment key={label}>
                        <dt className="text-eco-forest/60">{label}</dt>
                        <dd className="min-w-0 break-words mb-1 sm:mb-0">{value}</dd>
                    </Fragment>
                ))}
            </dl>
            {r.status === "pending" ? (
                <div className="flex flex-wrap gap-2">
                    <Button onClick={() => setDialog("approve")}>
                        <Check className="h-4 w-4 mr-1" /> Aprobar
                    </Button>
                    <Button variant="outline" onClick={() => setDialog("reject")}>
                        <X className="h-4 w-4 mr-1" /> Rechazar
                    </Button>
                </div>
            ) : (
                <p className="text-xs text-eco-forest/60">
                    {r.status === "approved" ? "Aprobada" : "Rechazada"}
                    {r.reviewed_by && ` por ${r.reviewed_by}`}
                    {r.reviewed_at && `, ${dateTime(r.reviewed_at)}`}.{r.note && ` Razón: ${r.note}`}
                </p>
            )}
            {dialog === "approve" && <ApproveDialog r={r} hosts={hosts} sites={sites} onClose={() => setDialog(null)} />}
            {dialog === "reject" && <RejectDialog r={r} onClose={() => setDialog(null)} />}
        </article>
    );
}

const APPROVE_TEXT: Record<OperatorRequest["kind"], (r: OperatorRequest) => string> = {
    collector: () => "Esta cuenta pasa a ser recolector. Corrige lo que haga falta: lo demás queda como lo pidió.",
    merchant: () => "La tienda empieza a cobrar con Zyrcle y sale en Dónde gastar. Antes, revisa el NIT y el certificado de existencia.",
    host: (r) => `Se crea la institución, con ${r.email} para el informe mensual. Sus sedes, con su horario y sus contenedores, las creas tú en Sedes.`,
    center: (r) => `Se crea el centro de acopio y su cuenta del portal con ${r.email}. Sus precios los pones tú en Precios.`,
};

const NAME_LABEL: Record<OperatorRequest["kind"], string> = {
    collector: "Nombre del recolector",
    merchant: "Nombre de la tienda",
    host: "Nombre de la institución",
    center: "Nombre del centro",
};

function ApproveDialog({ r, hosts, sites, onClose }: { r: OperatorRequest; hosts: HostRow[]; sites: SiteRow[]; onClose: () => void }) {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const start = useMemo(() => approveStart(r), [r]);
    const [f, setF] = useState<ApproveFields>(start);
    const [busy, setBusy] = useState(false);
    const set = <K extends keyof ApproveFields>(field: K, value: ApproveFields[K]) => setF((x) => ({ ...x, [field]: value }));
    const problem = approveProblem(r.kind, f);
    const id = (field: string) => `approve-${r.id}-${field}`;

    const approve = async () => {
        if (problem) return;
        setBusy(true);
        try {
            const out = await api.approveRequest(r.id, approveBody(r.kind, start, f));
            const told = toldApproval(r, f, out.notified);
            (told.told ? toast.success : toast.warning)(told.title, { description: told.text });
            onClose();
            await queryClient.invalidateQueries({ queryKey: ["op"] });
        } catch (e) {
            toast.error(consoleErrorText(e));
        } finally {
            setBusy(false);
        }
    };

    const hostPicker = (none: string | null) => (
        <div className="space-y-1">
            <Label>Institución</Label>
            <Select value={f.hostId ?? NONE} onValueChange={(v) => setF((x) => ({ ...x, hostId: v === NONE ? null : v, siteId: null }))}>
                <SelectTrigger aria-label="Institución">
                    <SelectValue placeholder="Elige una" />
                </SelectTrigger>
                <SelectContent>
                    {none && <SelectItem value={NONE}>{none}</SelectItem>}
                    {hosts.map((h) => (
                        <SelectItem key={h.id} value={h.id}>
                            {h.name}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Aprobar: {titleOf(r)}</DialogTitle>
                    <DialogDescription>{APPROVE_TEXT[r.kind](r)}</DialogDescription>
                </DialogHeader>
                <form
                    id={id("form")}
                    className="space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        approve();
                    }}
                >
                    <div className="space-y-1">
                        <Label htmlFor={id("name")}>{NAME_LABEL[r.kind]}</Label>
                        <Input id={id("name")} maxLength={200} value={f.name} onChange={(e) => set("name", e.target.value)} />
                    </div>
                    {r.kind === "collector" && hostPicker("Cualquiera: vacía los contenedores de todas")}
                    {r.kind === "merchant" && (
                        <>
                            <div className="space-y-1">
                                <Label htmlFor={id("nit")}>NIT</Label>
                                <Input id={id("nit")} maxLength={32} value={f.nit} onChange={(e) => set("nit", e.target.value)} />
                            </div>
                            {hostPicker(null)}
                            <div className="space-y-1">
                                <Label>Sede</Label>
                                <Select value={f.siteId ?? NONE} onValueChange={(v) => set("siteId", v === NONE ? null : v)} disabled={!f.hostId}>
                                    <SelectTrigger aria-label="Sede">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value={NONE}>Sin sede</SelectItem>
                                        {sites
                                            .filter((s) => s.host_id === f.hostId)
                                            .map((s) => (
                                                <SelectItem key={s.id} value={s.id}>
                                                    {s.name}
                                                </SelectItem>
                                            ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor={id("place")}>Dónde queda</Label>
                                <Input id={id("place")} maxLength={200} placeholder="Bloque 7, primer piso" value={f.place} onChange={(e) => set("place", e.target.value)} />
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1">
                                    <Label htmlFor={id("hours")}>Horario</Label>
                                    <Input id={id("hours")} maxLength={120} value={f.hours} onChange={(e) => set("hours", e.target.value)} />
                                </div>
                                <div className="space-y-1">
                                    <Label htmlFor={id("offer")}>Qué vende</Label>
                                    <Input id={id("offer")} maxLength={300} value={f.offer} onChange={(e) => set("offer", e.target.value)} />
                                </div>
                            </div>
                        </>
                    )}
                    {r.kind === "host" && (
                        <>
                            <div className="space-y-1">
                                <Label>Tipo</Label>
                                <Select value={f.hostKind} onValueChange={(v) => set("hostKind", v as HostKind)}>
                                    <SelectTrigger aria-label="Tipo de institución">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {(Object.keys(HOST_KIND) as HostKind[]).map((k) => (
                                            <SelectItem key={k} value={k}>
                                                {HOST_KIND[k]}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1">
                                <Label>Cómo recibe su 10 %</Label>
                                <Select value={f.payoutMode} onValueChange={(v) => set("payoutMode", v as PayoutMode)}>
                                    <SelectTrigger aria-label="Cómo recibe su 10 %">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {(Object.keys(PAYOUT_LABEL) as PayoutMode[]).map((m) => (
                                            <SelectItem key={m} value={m}>
                                                {PAYOUT_LABEL[m]}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {f.payoutMode === "account" && <p className="text-xs text-eco-forest/60">Después de aprobar, pon en Sedes la dirección de la cuenta de su tienda: hasta entonces, su parte espera.</p>}
                                {f.payoutMode === "transfer" && !r.bank && <p className="text-xs text-eco-forest/60">No dio cuenta bancaria: regístrala en Sedes antes de pagarle.</p>}
                            </div>
                            <div className="flex items-start gap-2 pt-1">
                                <Checkbox id={id("report")} checked={f.monthlyReport} onCheckedChange={(v) => set("monthlyReport", v === true)} className="mt-0.5" />
                                <Label htmlFor={id("report")} className="font-normal leading-snug">
                                    Recibe el certificado mensual en {r.email}
                                </Label>
                            </div>
                        </>
                    )}
                </form>
                {problem && <p className="text-sm text-amber-800">{problem}</p>}
                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button type="submit" form={id("form")} disabled={busy || problem !== null}>
                        <Check className="h-4 w-4 mr-1" /> Aprobar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function RejectDialog({ r, onClose }: { r: OperatorRequest; onClose: () => void }) {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const ok = note.trim().length >= 3;
    const where = r.kind === "collector" || r.kind === "merchant" ? "en la app y en su correo, si tiene" : "en su correo";

    const reject = async () => {
        if (!ok) return;
        setBusy(true);
        try {
            const out = await api.rejectRequest(r.id, note.trim());
            const told = toldRejection(out.notified);
            (told.told ? toast.success : toast.warning)(`Solicitud de ${titleOf(r)} rechazada`, { description: told.text });
            onClose();
            await queryClient.invalidateQueries({ queryKey: ["op", "requests"] });
        } catch (e) {
            toast.error(consoleErrorText(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Rechazar: {titleOf(r)}</DialogTitle>
                    <DialogDescription>
                        Escribe por qué. La persona lo lee {where}, así que escríbeselo a ella.{r.bank ? " La cuenta bancaria que dio se borra." : ""}
                    </DialogDescription>
                </DialogHeader>
                <form
                    id={`reject-${r.id}`}
                    className="space-y-1"
                    onSubmit={(e) => {
                        e.preventDefault();
                        reject();
                    }}
                >
                    <Label htmlFor={`reject-${r.id}-note`}>Razón</Label>
                    <Textarea
                        id={`reject-${r.id}-note`}
                        rows={4}
                        maxLength={1000}
                        placeholder="Por ahora no hay contenedores en esa sede. Te escribimos cuando lleguen."
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                    />
                </form>
                <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button type="submit" form={`reject-${r.id}`} variant="destructive" disabled={busy || !ok}>
                        <X className="h-4 w-4 mr-1" /> Rechazar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
