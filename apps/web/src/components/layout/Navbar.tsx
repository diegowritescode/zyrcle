// The bar of every page but the landing (docs/adr/0051). It used to be the hackathon's menu: it showed
// "Consola de operación" to every visitor, promised "Próximamente" for collectors and merchants that
// already had their screens in the app, and had no link to the app, the guide or the center portal.
// Now the public part is the same for everyone (the guide, the sites, the app), and the rest depends
// on who is signed in here: each person sees their own place and nobody else's.
import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Download, Menu, X } from "lucide-react";
import { WalletMenu } from "@/components/wallet/WalletMenu";
import { BrandLogo } from "@/components/brand/Logo";
import { useWallet } from "@/wallet/context";
import { ANDROID_APK_URL } from "@/lib/config";
import { placesFor, useStaffSessions, type Place } from "@/lib/places";
import { cn } from "@/lib/utils";

const PUBLIC: Place[] = [
    { to: "/guia", label: "Guía" },
    { to: "/sites", label: "Sedes y certificados" },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
        "rounded-full px-3 py-2 text-sm font-medium transition-colors",
        isActive ? "bg-[#17301f] text-white" : "text-[#2a3d30] hover:bg-[#eef2e6] hover:text-[#102117]",
    );

export function Navbar() {
    const [open, setOpen] = useState(false);
    const wallet = useWallet();
    const staff = useStaffSessions();
    const mine = placesFor({ participant: !!wallet.session, ...staff });

    return (
        <nav className="sticky top-0 z-50 w-full border-b border-[#102117]/10 bg-white/95 backdrop-blur-md">
            <div className="container mx-auto px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                    <Link to="/" className="flex items-center" aria-label="Zyrcle, inicio">
                        <BrandLogo size="sm" />
                    </Link>

                    <div className="hidden items-center gap-1 md:flex">
                        {PUBLIC.map((p) => (
                            <NavLink key={p.to} to={p.to} className={linkClass}>
                                {p.label}
                            </NavLink>
                        ))}
                        {mine.length ? <span className="mx-2 h-5 w-px bg-[#102117]/15" aria-hidden="true" /> : null}
                        {mine.map((p) => (
                            <NavLink key={p.to} to={p.to} className={linkClass}>
                                {p.label}
                            </NavLink>
                        ))}
                        <a
                            href={ANDROID_APK_URL}
                            className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-[#102117]/15 px-3 py-2 text-sm font-semibold text-[#102117] hover:bg-[#eef2e6]"
                        >
                            <Download className="h-4 w-4" /> App Android
                        </a>
                        <span className="ml-2">
                            <WalletMenu />
                        </span>
                    </div>

                    <div className="flex items-center gap-2 md:hidden">
                        <WalletMenu compact />
                        <button
                            onClick={() => setOpen(!open)}
                            className="grid h-9 w-9 place-items-center rounded-full bg-[#17301f] text-white"
                            aria-label={open ? "Cerrar menú" : "Abrir menú"}
                            aria-expanded={open}
                        >
                            {open ? <X size={16} /> : <Menu size={16} />}
                        </button>
                    </div>
                </div>

                {open ? (
                    <div className="space-y-1 pb-3 pt-4 md:hidden">
                        {[{ to: "/", label: "Inicio" }, ...PUBLIC].map((p) => (
                            <Link key={p.to} to={p.to} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 text-[#102117] hover:bg-[#eef2e6]">
                                {p.label}
                            </Link>
                        ))}
                        {mine.length ? (
                            <>
                                <p className="px-3 pb-1 pt-3 font-mono text-xs uppercase tracking-[0.14em] text-eco-forest">Lo tuyo</p>
                                {mine.map((p) => (
                                    <Link key={p.to} to={p.to} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 font-semibold text-[#102117] hover:bg-[#eef2e6]">
                                        {p.label}
                                    </Link>
                                ))}
                            </>
                        ) : null}
                        <a href={ANDROID_APK_URL} className="mt-3 flex items-center gap-2 rounded-xl bg-[#17301f] px-3 py-3 font-semibold text-white">
                            <Download className="h-4 w-4" /> Descargar la app de Android
                        </a>
                    </div>
                ) : null}
            </div>
        </nav>
    );
}
