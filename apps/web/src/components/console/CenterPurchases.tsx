import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MATERIALS, grams, pesos } from "@zyrcle/client";
import { Check, Image as ImageIcon, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CenterPurchase } from "@/console/api";
import { useConsole } from "@/console/context";
import { failed, signedGrams } from "@/console/format";
import { Section } from "./shared";

/** Purchases the collection centers registered in their portal, waiting for an operator
 * (docs/adr/0048). Accepting records the sale as the form below would; the bank match follows. */
export function CenterPurchases() {
    const { api } = useConsole();
    const drafts = useQuery({ queryKey: ["op", "purchases", "draft"], queryFn: () => api.purchases("draft"), refetchInterval: 30_000 });
    if (!drafts.data || drafts.data.length === 0) return null;
    return (
        <Section title="Compras enviadas por los centros" description="Revisa la foto del tiquete y los pesos. Al aceptar, se registra la venta y solo falta confirmar el pago en el banco">
            <div className="space-y-4">
                {drafts.data.map((p) => (
                    <PurchaseCard key={p.id} purchase={p} />
                ))}
            </div>
        </Section>
    );
}

function PurchaseCard({ purchase }: { purchase: CenterPurchase }) {
    const { api } = useConsole();
    const queryClient = useQueryClient();
    const [photo, setPhoto] = useState<string | null>(null);
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);

    const refresh = () => queryClient.invalidateQueries({ queryKey: ["op"] });
    const showPhoto = async () => {
        if (!purchase.ticket_scan_id) return;
        try {
            const file = await api.ticketImage(purchase.ticket_scan_id);
            setPhoto(URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.type })));
        } catch (e) {
            failed(e);
        }
    };
    const accept = async () => {
        setBusy(true);
        try {
            await api.acceptPurchase(purchase.id);
            toast.success("Venta registrada. Confírmala cuando veas el pago en el banco.");
            await refresh();
        } catch (e) {
            failed(e);
        } finally {
            setBusy(false);
        }
    };
    const reject = async () => {
        setBusy(true);
        try {
            await api.rejectPurchase(purchase.id, reason.trim());
            toast.success("Devuelta al centro con tu explicación.");
            await refresh();
        } catch (e) {
            failed(e);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="rounded-xl border border-eco-forest/10 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                <p className="font-semibold text-eco-forest">
                    {purchase.center_name} · tiquete {purchase.ticket_ref} · {purchase.bought_on}
                </p>
                <p className="text-xs text-eco-forest/60">Enviada por {purchase.submitted_by}</p>
            </div>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Bolsa</TableHead>
                        <TableHead>Báscula del centro</TableHead>
                        <TableHead>Báscula de Zyrcle</TableHead>
                        <TableHead className="text-right">Pagado</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {purchase.lines.map((l) => (
                        <TableRow key={l.bag}>
                            <TableCell>
                                <span className="font-mono">{l.bag}</span> · {MATERIALS[l.material ?? ""] ?? l.material}
                            </TableCell>
                            <TableCell>{grams(l.buyer_g)}</TableCell>
                            <TableCell>
                                {l.bag_g == null ? "—" : `${grams(l.bag_g)} (${signedGrams(l.buyer_g - l.bag_g)})`}
                            </TableCell>
                            <TableCell className="text-right">{pesos(l.amount_cop)}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            <p className="text-sm text-eco-forest mt-2">
                Total: <strong>{pesos(purchase.total_cop)}</strong>
            </p>
            {photo ? (
                <img src={photo} alt={`Tiquete ${purchase.ticket_ref}`} className="mt-3 max-h-80 rounded-lg border border-gray-100" />
            ) : (
                <Button size="sm" variant="ghost" className="mt-2" onClick={showPhoto}>
                    <ImageIcon className="h-4 w-4 mr-1" /> Ver la foto del tiquete
                </Button>
            )}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                <Button onClick={accept} disabled={busy}>
                    <Check className="h-4 w-4 mr-1" /> Aceptar y registrar la venta
                </Button>
                <div className="flex flex-1 gap-2">
                    <Input placeholder="Por qué la devuelves" value={reason} onChange={(e) => setReason(e.target.value)} aria-label={`Por qué devuelves el tiquete ${purchase.ticket_ref}`} />
                    <Button variant="outline" onClick={reject} disabled={busy || reason.trim().length < 3}>
                        <X className="h-4 w-4 mr-1" /> Devolver
                    </Button>
                </div>
            </div>
        </div>
    );
}
