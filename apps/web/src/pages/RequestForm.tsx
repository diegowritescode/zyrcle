// /solicitud/institucion and /solicitud/centro (docs/adr/0052): an institution asks to host Zyrcle's
// containers, a collection center asks to buy its material. No account and no app: the request
// reaches the team's console, the person gets a confirmation email, and someone on the team writes
// back. Before these, the only way in was the landing's WhatsApp button.
import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Building2, CheckCircle2, Loader2, Lock, Scale } from "lucide-react";
import type { HostKind } from "@zyrcle/client";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BrandMark } from "@/components/brand/Logo";
import { BankFields } from "@/components/bank/BankFields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { BankField, BankForm } from "@/lib/bank";
import {
    HOST_KINDS,
    centerBody,
    centerProblems,
    emptyCenter,
    emptyInstitution,
    institutionBody,
    institutionProblems,
    needsBank,
    requestErrorMessage,
    type CenterForm,
    type InstitutionForm,
    type PayoutMode,
    type Problems,
    type WebKind,
} from "@/lib/requests";

const INPUT = "h-12 rounded-xl text-base";

const COPY: Record<WebKind, { eyebrow: string; title: ReactNode; intro: string; guide: string; icon: typeof Building2 }> = {
    host: {
        eyebrow: "Solicitud de una institución",
        title: (
            <>
                Lleva Zyrcle <span className="font-serif text-[1.06em] font-normal italic text-[#a3e635]">a tu institución.</span>
            </>
        ),
        intro: "Universidades, conjuntos, empresas y espacios públicos. Cuéntanos quién eres y qué sedes tienen: el equipo de Zyrcle revisa la solicitud y te contacta para acordar dónde van los contenedores.",
        guide: "instituciones",
        icon: Building2,
    },
    center: {
        eyebrow: "Solicitud de un centro de acopio",
        title: (
            <>
                Compra el material <span className="font-serif text-[1.06em] font-normal italic text-[#a3e635]">de Zyrcle.</span>
            </>
        ),
        intro: "Para centros de acopio que quieren comprar las bolsas de Zyrcle, ya separadas y pesadas. El equipo revisa la solicitud, acuerda contigo los precios y crea tu cuenta del portal.",
        guide: "centros",
        icon: Scale,
    },
};

/** A labelled input with its problem underneath. */
function Field({ id, label, hint, problem, children }: { id: string; label: string; hint?: string; problem?: string; children: ReactNode }) {
    return (
        <div className="space-y-1.5">
            <Label htmlFor={id} className="text-sm font-semibold text-[#102117]">
                {label}
            </Label>
            {children}
            {hint && !problem ? <p className="text-sm text-eco-forest/60">{hint}</p> : null}
            {problem ? (
                <p id={`${id}-problem`} className="text-sm text-red-700">
                    {problem}
                </p>
            ) : null}
        </div>
    );
}

/** aria props for an input with a problem. */
const invalid = (id: string, problem?: string) => (problem ? { "aria-invalid": true, "aria-describedby": `${id}-problem` } : {});

function Group({ title, children }: { title: string; children: ReactNode }) {
    return (
        <fieldset className="space-y-4 border-t border-eco-forest/10 pt-6 first:border-t-0 first:pt-0">
            <legend className="mb-1 font-display text-xl font-extrabold tracking-tight text-[#102117]">{title}</legend>
            {children}
        </fieldset>
    );
}

/** The bank fields' problems, out of the form's `bank.<field>` keys. */
function bankOnly(problems: Problems): Partial<Record<BankField, string>> {
    const out: Partial<Record<BankField, string>> = {};
    for (const [k, v] of Object.entries(problems)) if (k.startsWith("bank.")) out[k.slice(5) as BankField] = v;
    return out;
}

/** Focus the first field that has a problem, so a phone scrolls to it. */
function focusFirst(problems: Problems, prefix: string) {
    const first = Object.keys(problems)[0];
    if (!first) return;
    document.getElementById(`${prefix}-${first.replace(".", "-")}`)?.focus();
}

function Contact<F extends { name: string; email: string; phone: string }>({
    prefix,
    form,
    set,
    problems,
    emailHint,
}: {
    prefix: string;
    form: F;
    set: (field: "name" | "email" | "phone", v: string) => void;
    problems: Problems;
    emailHint: string;
}) {
    return (
        <Group title="Quién es el contacto">
            <Field id={`${prefix}-name`} label="Tu nombre" problem={problems.name}>
                <Input id={`${prefix}-name`} className={INPUT} autoComplete="name" maxLength={200} value={form.name} onChange={(e) => set("name", e.target.value)} {...invalid(`${prefix}-name`, problems.name)} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
                <Field id={`${prefix}-email`} label="Correo" hint={emailHint} problem={problems.email}>
                    <Input
                        id={`${prefix}-email`}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        className={INPUT}
                        maxLength={254}
                        value={form.email}
                        onChange={(e) => set("email", e.target.value)}
                        {...invalid(`${prefix}-email`, problems.email)}
                    />
                </Field>
                <Field id={`${prefix}-phone`} label="Teléfono o WhatsApp" problem={problems.phone}>
                    <Input
                        id={`${prefix}-phone`}
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        className={INPUT}
                        placeholder="300 123 4567"
                        maxLength={40}
                        value={form.phone}
                        onChange={(e) => set("phone", e.target.value)}
                        {...invalid(`${prefix}-phone`, problems.phone)}
                    />
                </Field>
            </div>
        </Group>
    );
}

function Note({ prefix, value, onChange, problem }: { prefix: string; value: string; onChange: (v: string) => void; problem?: string }) {
    return (
        <Group title="Algo más (opcional)">
            <Field id={`${prefix}-note`} label="Nota para el equipo" problem={problem}>
                <Textarea id={`${prefix}-note`} rows={3} maxLength={1000} className="rounded-xl text-base" value={value} onChange={(e) => onChange(e.target.value)} {...invalid(`${prefix}-note`, problem)} />
            </Field>
        </Group>
    );
}

function Submit({ busy, error, disabled }: { busy: boolean; error: string | null; disabled?: boolean }) {
    return (
        <div className="space-y-4 border-t border-eco-forest/10 pt-6">
            {error ? (
                <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
                    {error}
                </p>
            ) : null}
            <Button type="submit" disabled={busy || disabled} className="h-12 w-full rounded-full bg-eco-forest-dark text-base text-white hover:bg-eco-forest sm:w-auto sm:px-8">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-label="Enviando" /> : "Enviar solicitud"}
            </Button>
            <p className="text-xs leading-relaxed text-eco-forest/60">
                Usamos estos datos solo para responderte y, si la aprobamos, para darte tu parte en Zyrcle. Lee la{" "}
                <Link to="/privacidad" className="underline underline-offset-2">
                    política de privacidad
                </Link>
                .
            </p>
        </div>
    );
}

function InstitutionRequest({ onSent }: { onSent: () => void }) {
    const options = useQuery({ queryKey: ["request-options"], queryFn: api.requestOptions, staleTime: 60_000, retry: 1 });
    const [form, setForm] = useState<InstitutionForm>(emptyInstitution);
    const [tried, setTried] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const bankEnabled = options.data?.bank ?? false;
    const problems = tried ? institutionProblems(form, bankEnabled) : {};
    const set = <K extends keyof InstitutionForm>(field: K, v: InstitutionForm[K]) => setForm((f) => ({ ...f, [field]: v }));

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        const found = institutionProblems(form, bankEnabled);
        if (Object.keys(found).length) {
            setTried(true);
            focusFirst(found, "inst");
            return;
        }
        setBusy(true);
        try {
            await api.askFromWeb(institutionBody(form, bankEnabled));
            onSent();
        } catch (err) {
            setError(requestErrorMessage(err, "host"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} noValidate className="space-y-8">
            <Group title="La institución">
                <Field id="inst-org_name" label="Nombre de la institución" problem={problems.org_name}>
                    <Input id="inst-org_name" className={INPUT} maxLength={200} autoComplete="organization" value={form.org_name} onChange={(e) => set("org_name", e.target.value)} {...invalid("inst-org_name", problems.org_name)} />
                </Field>
                <Field id="inst-host_kind" label="Qué tipo de institución es" problem={problems.host_kind}>
                    <Select value={form.host_kind} onValueChange={(v) => set("host_kind", v as HostKind)}>
                        <SelectTrigger id="inst-host_kind" className={INPUT} {...invalid("inst-host_kind", problems.host_kind)}>
                            <SelectValue placeholder="Elige una" />
                        </SelectTrigger>
                        <SelectContent>
                            {(Object.keys(HOST_KINDS) as HostKind[]).map((k) => (
                                <SelectItem key={k} value={k}>
                                    {HOST_KINDS[k]}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </Field>
                <Field id="inst-campuses" label="Qué sedes tiene y dónde" hint="Una por línea, con su barrio o dirección. Si sabes en qué bloques irían los contenedores, cuéntanos." problem={problems.campuses}>
                    <Textarea
                        id="inst-campuses"
                        rows={4}
                        maxLength={1000}
                        className="rounded-xl text-base"
                        placeholder={"Sede principal: Calle 73 #76A-354\nSede norte: Bello, cerca de la estación"}
                        value={form.campuses}
                        onChange={(e) => set("campuses", e.target.value)}
                        {...invalid("inst-campuses", problems.campuses)}
                    />
                </Field>
                <Field id="inst-address" label="Dirección principal y ciudad" problem={problems.address}>
                    <Input id="inst-address" className={INPUT} maxLength={300} autoComplete="street-address" placeholder="Calle 73 #76A-354, Medellín" value={form.address} onChange={(e) => set("address", e.target.value)} {...invalid("inst-address", problems.address)} />
                </Field>
            </Group>

            <Contact prefix="inst" form={form} set={(f, v) => set(f, v)} problems={problems} emailHint="Aquí llegan la confirmación y, si se aprueba, el certificado mensual." />

            <Group title="Cómo recibe su 10 %">
                <p className="text-sm leading-relaxed text-[#2a3d30]">La institución recibe el 10 % de cada venta del material que se recoge en sus sedes.</p>
                <RadioGroup value={form.payout_mode} onValueChange={(v) => set("payout_mode", v as PayoutMode)} aria-label="Cómo recibe su 10 %" className="gap-3">
                    <label htmlFor="inst-payout-transfer" className="flex cursor-pointer items-start gap-3 rounded-xl border border-eco-forest/15 p-4 has-[[data-state=checked]]:border-eco-forest">
                        <RadioGroupItem id="inst-payout-transfer" value="transfer" className="mt-1" aria-labelledby="inst-payout-transfer-title" aria-describedby="inst-payout-transfer-text" />
                        <span>
                            <span id="inst-payout-transfer-title" className="block font-semibold text-[#102117]">
                                Transferencia a la cuenta bancaria de la institución (recomendado)
                            </span>
                            <span id="inst-payout-transfer-text" className="block text-sm text-eco-forest/70">
                                Zyrcle le transfiere en pesos cada mes y le avisa por correo con el monto y la referencia.
                            </span>
                        </span>
                    </label>
                    <label htmlFor="inst-payout-account" className="flex cursor-pointer items-start gap-3 rounded-xl border border-eco-forest/15 p-4 has-[[data-state=checked]]:border-eco-forest">
                        <RadioGroupItem id="inst-payout-account" value="account" className="mt-1" aria-labelledby="inst-payout-account-title" aria-describedby="inst-payout-account-text" />
                        <span>
                            <span id="inst-payout-account-title" className="block font-semibold text-[#102117]">
                                A la cuenta en Zyrcle de su tienda en el campus
                            </span>
                            <span id="inst-payout-account-text" className="block text-sm text-eco-forest/70">
                                Si la institución tiene una tienda que ya cobra con Zyrcle. El equipo te pregunta cuál es.
                            </span>
                        </span>
                    </label>
                </RadioGroup>
                {form.payout_mode === "transfer" ? (
                    options.isPending ? (
                        <p className="flex items-center gap-2 text-sm text-eco-forest/70">
                            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
                        </p>
                    ) : options.isError ? (
                        <div role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                            No pudimos cargar esta parte del formulario. Revisa tu conexión y{" "}
                            <button type="button" className="font-semibold underline" onClick={() => options.refetch()}>
                                vuelve a intentarlo
                            </button>
                            .
                        </div>
                    ) : needsBank(form, bankEnabled) ? (
                        <div className="space-y-4 rounded-2xl bg-[#eef2e6] p-4 sm:p-5">
                            <p className="font-semibold text-[#102117]">La cuenta bancaria de la institución</p>
                            <BankFields id="inst-bank" large value={form.bank} onChange={(b: BankForm) => set("bank", b)} problems={bankOnly(problems)} />
                            <p className="flex items-start gap-2 text-sm leading-relaxed text-[#2a3d30]">
                                <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                                El número de cuenta y el documento se guardan cifrados. Solo el equipo de Zyrcle ve el número completo, cuando va a transferir, y queda registrado quién lo vio.
                            </p>
                        </div>
                    ) : (
                        <p className="rounded-xl bg-[#eef2e6] p-4 text-sm text-[#2a3d30]">El equipo de Zyrcle te pide los datos de la cuenta bancaria por otro medio.</p>
                    )
                ) : null}
            </Group>

            <Note prefix="inst" value={form.note} onChange={(v) => set("note", v)} problem={problems.note} />

            <Submit busy={busy} error={error} disabled={form.payout_mode === "transfer" && !options.data} />
        </form>
    );
}

function CenterRequest({ onSent }: { onSent: () => void }) {
    const [form, setForm] = useState<CenterForm>(emptyCenter);
    const [tried, setTried] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const problems = tried ? centerProblems(form) : {};
    const set = (field: keyof CenterForm, v: string) => setForm((f) => ({ ...f, [field]: v }));

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        const found = centerProblems(form);
        if (Object.keys(found).length) {
            setTried(true);
            focusFirst(found, "center");
            return;
        }
        setBusy(true);
        try {
            await api.askFromWeb(centerBody(form));
            onSent();
        } catch (err) {
            setError(requestErrorMessage(err, "center"));
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} noValidate className="space-y-8">
            <Group title="El centro de acopio">
                <Field id="center-org_name" label="Nombre del centro" problem={problems.org_name}>
                    <Input id="center-org_name" className={INPUT} maxLength={200} autoComplete="organization" value={form.org_name} onChange={(e) => set("org_name", e.target.value)} {...invalid("center-org_name", problems.org_name)} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="center-tax_id" label="NIT (si lo tiene)" problem={problems.tax_id}>
                        <Input id="center-tax_id" className={INPUT} maxLength={32} placeholder="900123456-7" value={form.tax_id} onChange={(e) => set("tax_id", e.target.value)} {...invalid("center-tax_id", problems.tax_id)} />
                    </Field>
                    <Field id="center-address" label="Dirección y ciudad" problem={problems.address}>
                        <Input id="center-address" className={INPUT} maxLength={300} autoComplete="street-address" placeholder="Carrera 65 #30-12, Medellín" value={form.address} onChange={(e) => set("address", e.target.value)} {...invalid("center-address", problems.address)} />
                    </Field>
                </div>
            </Group>

            <Contact prefix="center" form={form} set={set} problems={problems} emailHint="Con este correo entras al portal de centros, si se aprueba." />

            <Note prefix="center" value={form.note} onChange={(v) => set("note", v)} problem={problems.note} />

            <Submit busy={busy} error={error} />
        </form>
    );
}

function Sent({ kind }: { kind: WebKind }) {
    return (
        <div role="status" className="text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-eco-emerald" />
            <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#102117]">Recibimos tu solicitud.</h2>
            <p className="mx-auto mt-3 max-w-md leading-relaxed text-[#2a3d30]">Te llega un correo de confirmación y el equipo de Zyrcle te contacta.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Link to={`/guia#${COPY[kind].guide}`} className="inline-flex items-center gap-2 rounded-full bg-eco-forest-dark px-5 py-3 font-semibold text-white hover:bg-eco-forest">
                    Qué pasa después
                </Link>
                <Link to="/" className="inline-flex items-center gap-2 rounded-full border border-[#102117]/20 px-5 py-3 font-semibold text-[#102117] hover:bg-[#f6f7f1]">
                    Volver al inicio
                </Link>
            </div>
        </div>
    );
}

export default function RequestForm({ kind }: { kind: WebKind }) {
    const [sent, setSent] = useState(false);
    const copy = COPY[kind];
    const Icon = copy.icon;
    const done = () => {
        setSent(true);
        window.scrollTo({ top: 0 });
    };

    return (
        <div className="flex min-h-screen flex-col bg-[#f6f7f1]">
            <Navbar />
            <header className="relative overflow-hidden bg-[#17301f] text-[#eef5ea]">
                <div className="container relative z-10 mx-auto px-4 py-12 sm:py-16">
                    <Link to={`/guia#${copy.guide}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-[#cfe0cc] hover:text-white">
                        <ArrowLeft className="h-4 w-4" /> Volver a la guía
                    </Link>
                    <p className="mt-6 flex items-center gap-3 font-mono text-xs uppercase tracking-[0.14em] text-[#a3e635]">
                        <span className="h-0.5 w-6 rounded bg-[#a3e635]" /> {copy.eyebrow}
                    </p>
                    <h1 className="mt-4 max-w-3xl font-display text-4xl font-extrabold leading-[0.98] tracking-tight sm:text-5xl">{copy.title}</h1>
                    <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[#cfe0cc]">{copy.intro}</p>
                </div>
                <BrandMark className="pointer-events-none absolute -bottom-28 -right-24 h-[360px] w-[360px] text-[#a3e635] opacity-[0.1]" />
            </header>
            <main className="container mx-auto flex-grow px-4 py-10">
                <div className="mx-auto max-w-2xl rounded-3xl border border-eco-forest/10 bg-white p-5 shadow-[0_30px_70px_-45px_rgba(16,33,23,0.55)] sm:p-9">
                    {sent ? (
                        <Sent kind={kind} />
                    ) : (
                        <>
                            <div className="mb-8 flex items-center gap-3">
                                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#84cc16]/20 text-eco-forest-dark">
                                    <Icon className="h-5 w-5" />
                                </span>
                                <p className="text-sm leading-relaxed text-eco-forest/70">No necesitas cuenta ni app. Toma unos minutos.</p>
                            </div>
                            {kind === "host" ? <InstitutionRequest onSent={done} /> : <CenterRequest onSent={done} />}
                        </>
                    )}
                </div>
            </main>
            <Footer />
        </div>
    );
}
