// /entrar: sign in or sign up with an emailed code, no passwords (docs/adr/0050). A new address gets
// its account right there; MetaMask and Core stay as an option for people who already use them.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, Mail, ShieldCheck, Smartphone, Sparkles, Wallet } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@zyrcle/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrandLogo, BrandMark } from "@/components/brand/Logo";
import { useWallet } from "@/wallet/context";

/** Only paths inside the app, so a crafted link cannot send people elsewhere after signing in. */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/recycling";
}

function detailCode(e: unknown): string | undefined {
  return e instanceof ApiError ? e.code : undefined;
}

function codeError(e: unknown): string {
  if (!(e instanceof ApiError)) return "No hay conexión con Zyrcle. Intenta de nuevo.";
  const code = detailCode(e);
  if (e.status === 401) return "Ese código no es o ya venció. Revisa el último correo o pide otro.";
  if (code === "email_taken") return "Otra cuenta ya usa ese correo.";
  if (code === "key_retired") return "Esta cuenta se movió a otro teléfono. Entra con el correo de esa cuenta.";
  if (e.status === 429) return "Demasiados intentos. Espera un momento y vuelve a intentar.";
  return "No pudimos entrar. Intenta de nuevo.";
}

function sendError(e: unknown): string {
  if (!(e instanceof ApiError)) return "No hay conexión con Zyrcle. Intenta de nuevo.";
  const code = detailCode(e);
  if (e.status === 422) return "Ese correo no parece válido.";
  if (code === "too_soon") return "Ya te mandamos un código. Espera un minuto para pedir otro.";
  if (code === "too_many_codes") return "Pediste muchos códigos hoy. Intenta mañana o usa el último que te llegó.";
  if (code === "email_unavailable") return "El envío de correos no está disponible en este momento.";
  return "No pudimos enviar el código. Intenta de nuevo.";
}

const FACTS = [
  { icon: ShieldCheck, text: "Sin contraseñas: un código a tu correo y listo." },
  { icon: Sparkles, text: "Si es tu primera vez, tu cuenta se crea ahí mismo." },
  { icon: Smartphone, text: "Pagos y cambio a pesos, desde la app del celular." },
];

export default function SignIn() {
  const wallet = useWallet();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await wallet.requestCode(email.trim());
      setSentTo(r.sent_to);
      setResendIn(r.resend_in_s);
      setCode("");
      setStep("code");
    } catch (err) {
      setError(sendError(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (value: string) => {
    if (value.length !== 6 || busy) return;
    setError(null);
    setBusy(true);
    try {
      const { created } = await wallet.signInWithCode(email.trim(), value);
      toast.success(created ? "Tu cuenta está lista" : "Entraste a Zyrcle", {
        description: created ? "Ya puedes reciclar y recibir tu anticipo." : undefined,
      });
      navigate(next, { replace: true });
    } catch (err) {
      setError(codeError(err));
      setCode("");
      codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const withWallet = async () => {
    setError(null);
    if (!(await wallet.connectInjected())) return;
    try {
      await wallet.ensureToken();
      navigate(next, { replace: true });
    } catch {
      setError("La wallet no firmó la entrada.");
    }
  };

  return (
    <div className="grid min-h-screen bg-[#eef2e6] lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[#17301f] p-12 text-[#eef5ea] lg:flex lg:flex-col lg:justify-between">
        <Link to="/" aria-label="Zyrcle, inicio" className="relative z-10 w-fit">
          <BrandLogo tone="light" />
        </Link>
        <div className="relative z-10 max-w-md">
          <p className="mb-5 flex items-center gap-3 font-mono text-xs uppercase tracking-[0.14em] text-[#a3e635]">
            <span className="h-0.5 w-6 rounded bg-[#a3e635]" /> Tu cuenta Zyrcle
          </p>
          <h1 className="font-display text-5xl font-extrabold leading-[0.95] tracking-tight">
            Recicla, cobra <span className="font-serif text-[1.08em] font-normal italic text-[#a3e635]">y sigue cada kilo.</span>
          </h1>
          <ul className="mt-10 space-y-4">
            {FACTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-[#cfe0cc]">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#a3e635]" /> {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative z-10 text-sm text-[#9fb3a4]">Red de pruebas: los saldos todavía no tienen valor real.</p>
        <BrandMark className="pointer-events-none absolute -bottom-24 -right-24 h-[460px] w-[460px] text-[#a3e635] opacity-[0.12]" />
      </aside>

      <main className="flex min-h-screen flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="Zyrcle, inicio" className="lg:hidden">
            <BrandLogo size="sm" />
          </Link>
          <Link to="/" className="ml-auto inline-flex items-center gap-1.5 text-sm font-medium text-eco-forest/70 hover:text-eco-forest">
            <ArrowLeft className="h-4 w-4" /> Volver al inicio
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          {wallet.session ? (
            <div className="rounded-3xl border border-eco-forest/10 bg-white p-8 shadow-[0_30px_70px_-45px_rgba(16,33,23,0.55)]">
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#102117]">Ya entraste</h2>
              <p className="mt-2 text-eco-forest/70">{wallet.session.email ?? "Con tu wallet"}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button className="rounded-full bg-eco-forest-dark px-6 text-white hover:bg-eco-forest" onClick={() => navigate(next)}>
                  Continuar
                </Button>
                <Button variant="outline" className="rounded-full" onClick={() => wallet.signOut()}>
                  Salir
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-eco-forest/10 bg-white p-7 shadow-[0_30px_70px_-45px_rgba(16,33,23,0.55)] sm:p-9">
              {step === "email" ? (
                <form onSubmit={send} noValidate>
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#84cc16]/20 text-eco-forest-dark">
                    <Mail className="h-6 w-6" />
                  </span>
                  <h2 className="mt-5 font-display text-3xl font-extrabold tracking-tight text-[#102117]">
                    Entra o crea <span className="font-serif font-normal italic text-eco-forest">tu cuenta</span>
                  </h2>
                  <p className="mt-2 text-eco-forest/70">Escribe tu correo y te mandamos un código de 6 dígitos.</p>
                  <label htmlFor="signin-email" className="mt-7 block text-sm font-semibold text-[#102117]">
                    Correo
                  </label>
                  <Input
                    id="signin-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="tucorreo@ejemplo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-2 h-12 rounded-xl text-base"
                    required
                  />
                  {error ? (
                    <p role="alert" className="mt-3 text-sm text-red-700">
                      {error}
                    </p>
                  ) : null}
                  <Button type="submit" disabled={busy || !email.includes("@")} className="mt-6 h-12 w-full rounded-full bg-eco-forest-dark text-base text-white hover:bg-eco-forest">
                    {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : "Enviar código"}
                  </Button>
                </form>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    verify(code);
                  }}
                  noValidate
                >
                  <button type="button" onClick={() => setStep("email")} className="inline-flex items-center gap-1.5 text-sm font-medium text-eco-forest/70 hover:text-eco-forest">
                    <ArrowLeft className="h-4 w-4" /> Cambiar correo
                  </button>
                  <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-[#102117]">
                    Revisa <span className="font-serif font-normal italic text-eco-forest">tu correo</span>
                  </h2>
                  <p className="mt-2 text-eco-forest/70">
                    Mandamos un código a <strong className="text-[#102117]">{sentTo}</strong>. Vence en 10 minutos.
                  </p>
                  <label htmlFor="signin-code" className="mt-7 block text-sm font-semibold text-[#102117]">
                    Código
                  </label>
                  <Input
                    id="signin-code"
                    ref={codeRef}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]*"
                    maxLength={6}
                    placeholder="000000"
                    value={code}
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                      setCode(v);
                      if (v.length === 6) verify(v);
                    }}
                    className="mt-2 h-14 rounded-xl text-center font-mono text-2xl tracking-[0.5em]"
                  />
                  {error ? (
                    <p role="alert" className="mt-3 text-sm text-red-700">
                      {error}
                    </p>
                  ) : null}
                  <Button type="submit" disabled={busy || code.length !== 6} className="mt-6 h-12 w-full rounded-full bg-eco-forest-dark text-base text-white hover:bg-eco-forest">
                    {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : "Entrar"}
                  </Button>
                  <button
                    type="button"
                    disabled={resendIn > 0 || busy}
                    onClick={() => send()}
                    className="mt-4 w-full text-center text-sm font-medium text-eco-forest disabled:text-eco-forest/40"
                  >
                    {resendIn > 0 ? `Pedir otro código en ${resendIn} s` : "Pedir otro código"}
                  </button>
                </form>
              )}

              {wallet.hasInjected ? (
                <div className="mt-8 border-t border-eco-forest/10 pt-6">
                  <p className="text-center text-xs font-medium uppercase tracking-[0.12em] text-eco-forest/50">¿Ya usas cripto?</p>
                  <Button variant="outline" onClick={withWallet} className="mt-3 h-11 w-full rounded-full">
                    <Wallet className="mr-2 h-4 w-4" /> Entrar con MetaMask o Core
                  </Button>
                </div>
              ) : null}
            </div>
          )}
          <p className="mt-6 text-center text-xs leading-relaxed text-eco-forest/60">
            Al entrar aceptas los{" "}
            <Link to="/terminos" className="underline underline-offset-2">
              términos
            </Link>{" "}
            y la{" "}
            <Link to="/privacidad" className="underline underline-offset-2">
              política de privacidad
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  );
}
