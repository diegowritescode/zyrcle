import { Check, Copy, LogIn, LogOut, Plus, RefreshCw, Smartphone } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { pesos, shortHex } from "@zyrcle/client";
import { useWallet } from "@/wallet/context";

const HOW = {
    email: "Entraste con tu correo",
    key: "Entraste con la llave de este navegador",
    injected: "Entraste con MetaMask o Core",
} as const;

function maskEmail(email: string): string {
    const [local, domain] = email.split("@");
    return `${local.slice(0, 1)}•••@${domain}`;
}

/** The participant's place in the bar (docs/adr/0050): "Entrar" when nobody is signed in, else who
 * they are, their balance and "Salir". No wallet jargon unless they came with their own wallet. */
export function WalletMenu({ compact = false }: { compact?: boolean }) {
    const wallet = useWallet();
    const location = useLocation();
    const [copied, setCopied] = useState(false);
    const session = wallet.session;

    if (!session) {
        const next = encodeURIComponent(location.pathname + location.search);
        return (
            <Button asChild size={compact ? "sm" : "default"} className="rounded-full bg-eco-forest-dark text-white hover:bg-eco-forest">
                <Link to={`/entrar?next=${next}`}>
                    <LogIn className="h-4 w-4 mr-1.5" /> Entrar
                </Link>
            </Button>
        );
    }

    const label = session.email ? maskEmail(session.email) : shortHex(session.account);
    const initial = (session.email ?? "z").slice(0, 1).toUpperCase();

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(session.account);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch {
            /* clipboard blocked */
        }
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size={compact ? "sm" : "default"}
                    className={cn("flex items-center gap-2 rounded-full border border-eco-forest/15 bg-white hover:bg-eco-emerald/5 text-eco-forest-dark", compact ? "px-1.5" : "pl-1.5 pr-3")}
                    aria-label="Tu cuenta"
                >
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-eco-forest-dark font-display text-sm font-bold text-white">{initial}</span>
                    {compact ? null : <span className="text-sm font-medium">{label}</span>}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72 rounded-xl border-eco-emerald/20 bg-white shadow-sm">
                <DropdownMenuLabel className="text-eco-forest">
                    <span className="block text-xs font-normal text-eco-forest/60">{HOW[session.via]}</span>
                    <span className="mt-1 block font-display text-3xl font-extrabold tracking-tight text-eco-forest-dark">
                        {wallet.balance === null ? "—" : pesos(wallet.balance, 0)}
                    </span>
                    <span className="block text-xs font-normal text-eco-forest/60">tu saldo · red de pruebas</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={(e) => { e.preventDefault(); copy(); }} className="text-eco-forest">
                    {copied ? <Check className="mr-2 h-4 w-4 text-eco-emerald" /> : <Copy className="mr-2 h-4 w-4" />}
                    <code className="font-mono text-xs" title="Tu cuenta: aquí llega tu plata">{shortHex(session.account)}</code>
                    <span className="ml-auto text-xs text-eco-forest/60">{copied ? "Copiada" : "Copiar"}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => wallet.refreshBalance()} className="text-eco-forest">
                    <RefreshCw className="mr-2 h-4 w-4" /> Actualizar saldo
                </DropdownMenuItem>
                {session.via === "injected" ? (
                    <DropdownMenuItem onSelect={() => wallet.addChain()} className="text-eco-forest">
                        <Plus className="mr-2 h-4 w-4" /> Agregar ZyrcleChain a la wallet
                    </DropdownMenuItem>
                ) : null}
                {session.via === "email" ? (
                    <p className="flex gap-2 px-2 py-2 text-xs leading-snug text-eco-forest/70">
                        <Smartphone className="mt-0.5 h-4 w-4 shrink-0" /> Para pagar en comercios o cambiar a pesos, usa la app de Zyrcle en tu celular.
                    </p>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => wallet.signOut()} className="text-eco-forest">
                    <LogOut className="mr-2 h-4 w-4" /> Salir
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
