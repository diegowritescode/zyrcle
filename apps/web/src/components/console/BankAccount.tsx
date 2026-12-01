import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { dateTime, type BankAccountView } from "@zyrcle/client";
import { Eye, EyeOff, Landmark, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { BankFields } from "@/components/bank/BankFields";
import type { BankAccountRevealed } from "@/console/api";
import { useConsole } from "@/console/context";
import { consoleErrorText } from "@/console/errors";
import { useBankEnabled } from "@/console/useBankEnabled";
import { NO_BANK_KEY, accountHolder, bankBody, bankProblems, emptyBank, maskedAccount, type BankForm } from "@/lib/bank";

/**
 * A merchant's or an institution's bank account in the console (docs/adr/0052): which account it
 * is, the whole number only on purpose (the API records who saw it, and when), and a form to set
 * it. Without the server's bank key, it says to ask for the account by other means.
 */
export function BankAccount({
    owner,
    ownerId,
    ownerName,
    view,
    editable = true,
}: {
    owner: "merchant" | "host";
    ownerId: string;
    /** Whose account, for the confirmation before showing the number. */
    ownerName: string;
    /** Already loaded by the caller (an institution's payouts carry it); otherwise fetched here. */
    view?: BankAccountView | null;
    editable?: boolean;
}) {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const bankEnabled = useBankEnabled();
    const fetched = useQuery({ queryKey: ["op", "bank", owner, ownerId], queryFn: () => api.bankAccount(owner, ownerId), enabled: view === undefined });
    const account = view !== undefined ? view : fetched.data;
    const [revealed, setRevealed] = useState<BankAccountRevealed | null>(null);
    const [confirming, setConfirming] = useState(false);
    const [editing, setEditing] = useState(false);
    const [form, setForm] = useState<BankForm>(() => emptyBank(owner === "host" ? "NIT" : "CC"));
    const [tried, setTried] = useState(false);
    const [busy, setBusy] = useState(false);

    // The number stays on screen only while it is needed: a new account hides the old one's.
    useEffect(() => setRevealed(null), [account?.last4, account?.updated_at]);

    const reveal = async () => {
        setConfirming(false);
        setBusy(true);
        try {
            setRevealed(await api.revealBankAccount(owner, ownerId));
        } catch (e) {
            toast.error(consoleErrorText(e, { bank: true }));
        } finally {
            setBusy(false);
        }
    };

    const problems = tried ? bankProblems(form) : {};
    const save = async () => {
        if (Object.keys(bankProblems(form)).length) {
            setTried(true);
            return;
        }
        setBusy(true);
        try {
            const saved = await api.setBankAccount(owner, ownerId, bankBody(form));
            toast.success(`Cuenta de ${ownerName} guardada: ${maskedAccount(saved)}`);
            setEditing(false);
            setTried(false);
            setForm(emptyBank(owner === "host" ? "NIT" : "CC"));
            await queryClient.invalidateQueries({ queryKey: ["op", "bank", owner, ownerId] });
            await queryClient.invalidateQueries({ queryKey: ["op", "host-payouts"] });
        } catch (e) {
            toast.error(consoleErrorText(e, { bank: true }));
        } finally {
            setBusy(false);
        }
    };

    if (view === undefined && fetched.isPending) return <Loader2 className="h-4 w-4 animate-spin text-eco-emerald" aria-label="Cargando la cuenta bancaria" />;

    return (
        <div className="space-y-2 min-w-0">
            <div className="flex items-start gap-2 text-sm">
                <Landmark className="h-4 w-4 mt-0.5 shrink-0 text-eco-forest/70" />
                {fetched.isError && view === undefined ? (
                    <span className="text-red-700">No pudimos cargar la cuenta bancaria.</span>
                ) : account ? (
                    <span className="min-w-0 break-words">
                        <span className="font-medium text-eco-forest">{maskedAccount(account)}</span>
                        <span className="text-eco-forest/70"> · {accountHolder(account)}</span>
                    </span>
                ) : (
                    <span className="text-eco-forest/60">Sin cuenta bancaria.</span>
                )}
            </div>
            {revealed && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm space-y-1">
                    <p>
                        Número: <span className="font-mono font-semibold select-all break-all">{revealed.number}</span>
                    </p>
                    <p>
                        Documento del titular: <span className="font-mono select-all">{revealed.holder_id_type} {revealed.holder_id}</span>
                    </p>
                    <Button size="sm" variant="ghost" className="-ml-2" onClick={() => setRevealed(null)}>
                        <EyeOff className="h-3.5 w-3.5 mr-1" /> Ocultar
                    </Button>
                </div>
            )}
            {bankEnabled === false ? (
                <p className="text-xs text-amber-800">{NO_BANK_KEY}</p>
            ) : (
                <div className="flex flex-wrap gap-2">
                    {account && !revealed && (
                        <Button size="sm" variant="outline" disabled={busy || bankEnabled === undefined} onClick={() => setConfirming(true)}>
                            <Eye className="h-3.5 w-3.5 mr-1" /> Ver número completo
                        </Button>
                    )}
                    {editable && !editing && (
                        <Button size="sm" variant="outline" disabled={bankEnabled === undefined} onClick={() => setEditing(true)}>
                            {account ? "Cambiar cuenta" : "Registrar cuenta"}
                        </Button>
                    )}
                </div>
            )}
            {account?.updated_by && <p className="text-xs text-eco-forest/50">Última vez la cambió {account.updated_by.startsWith("merchant:") ? "el comercio" : account.updated_by}, {dateTime(account.updated_at)}.</p>}
            {editing && bankEnabled && (
                <form
                    className="rounded-xl border border-gray-100 p-3 sm:p-4 space-y-3"
                    onSubmit={(e) => {
                        e.preventDefault();
                        save();
                    }}
                >
                    <p className="text-sm text-eco-forest/70">
                        {account ? "La cuenta nueva reemplaza la anterior." : "Se guarda cifrada."} Escríbela tal como te la dieron: Zyrcle le transfiere a esta cuenta.
                    </p>
                    <BankFields id={`bank-${owner}-${ownerId}`} value={form} onChange={setForm} problems={problems} />
                    <div className="flex flex-wrap gap-2">
                        <Button type="submit" size="sm" disabled={busy}>
                            Guardar cuenta
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                                setEditing(false);
                                setTried(false);
                            }}
                        >
                            Cancelar
                        </Button>
                    </div>
                </form>
            )}
            <AlertDialog open={confirming} onOpenChange={setConfirming}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>¿Ver el número completo?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Vas a ver el número de cuenta y el documento del titular de {ownerName}. Queda registrado que lo viste tú, y cuándo. Hazlo solo para transferirle.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={reveal}>Ver el número</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
