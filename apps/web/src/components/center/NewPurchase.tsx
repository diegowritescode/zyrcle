import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MATERIALS, pesos } from "@zyrcle/client";
import { Camera, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Empty, Loading, Section } from "@/components/console/shared";
import { useCenter } from "@/center/context";
import { failed } from "@/console/format";
import { photoToJpeg } from "@/console/photo";
import { kgToGrams } from "@/center/format";

interface Line {
    kg: string;
    amount_cop: string;
}

/** Register a purchase (docs/adr/0048): the bags bought, the weight on the center's own scale and
 * the pesos paid for each, the ticket number and date, and a photo of the ticket. Zyrcle's weight
 * of each bag is never shown here, so the scale stays an independent check. */
export function NewPurchase() {
    const { api } = useCenter();
    const queryClient = useQueryClient();
    const bags = useQuery({ queryKey: ["center", "bags"], queryFn: api.bags, refetchInterval: 30_000 });
    const [ticket, setTicket] = useState("");
    // Today in the staff member's own time zone (toISOString gives tomorrow's date at night here).
    const [boughtOn, setBoughtOn] = useState(() => new Date().toLocaleDateString("en-CA"));
    const [lines, setLines] = useState<Record<string, Line>>({});
    const [photo, setPhoto] = useState<{ base64: string; previewUrl: string } | null>(null);
    const [busy, setBusy] = useState(false);

    const picked = Object.entries(lines);
    const valid =
        ticket.trim() !== "" &&
        photo !== null &&
        picked.length > 0 &&
        picked.every(([, l]) => kgToGrams(l.kg) > 0 && Number(l.amount_cop) > 0);
    const total = picked.reduce((sum, [, l]) => sum + (Number(l.amount_cop) || 0), 0);

    const toggle = (code: string, on: boolean) =>
        setLines((prev) => {
            const next = { ...prev };
            if (on) next[code] = { kg: "", amount_cop: "" };
            else delete next[code];
            return next;
        });
    const edit = (code: string, field: keyof Line, value: string) => setLines((prev) => ({ ...prev, [code]: { ...prev[code], [field]: value } }));

    const pickPhoto = async (file: File | undefined) => {
        if (!file) return;
        try {
            setPhoto(await photoToJpeg(file));
        } catch (e) {
            failed(e);
        }
    };

    const send = async () => {
        if (!photo) return;
        setBusy(true);
        try {
            await api.submit({
                ticket_ref: ticket.trim(),
                bought_on: boughtOn,
                lines: picked.map(([bag, l]) => ({ bag, buyer_g: kgToGrams(l.kg), amount_cop: Number(l.amount_cop) })),
                photo: { image_base64: photo.base64, media_type: "image/jpeg" },
            });
            toast.success("Compra enviada. Zyrcle la revisa y te avisamos aquí.");
            setLines({});
            setTicket("");
            setPhoto(null);
            await queryClient.invalidateQueries({ queryKey: ["center"] });
        } catch (e) {
            failed(e);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Section title="Registrar una compra" description="Marca las bolsas que compraste y escribe lo que marcó tu báscula y lo que pagaste por cada una">
            <div className="grid gap-3 sm:grid-cols-2 mb-4">
                <div className="space-y-1">
                    <Label htmlFor="purchase-ticket">Número del tiquete</Label>
                    <Input id="purchase-ticket" value={ticket} onChange={(e) => setTicket(e.target.value)} />
                </div>
                <div className="space-y-1">
                    <Label htmlFor="purchase-date">Fecha de la compra</Label>
                    <Input id="purchase-date" type="date" value={boughtOn} onChange={(e) => setBoughtOn(e.target.value)} />
                </div>
            </div>

            {bags.isLoading ? (
                <Loading />
            ) : (bags.data ?? []).length === 0 ? (
                <Empty>No hay bolsas selladas para tu centro en este momento.</Empty>
            ) : (
                <ul className="space-y-2">
                    {(bags.data ?? []).map((b) => {
                        const line = lines[b.code];
                        return (
                            <li key={b.code} className="rounded-lg border border-gray-100 p-3">
                                <label className="flex items-center gap-3 cursor-pointer">
                                    <Checkbox checked={line !== undefined} onCheckedChange={(on) => toggle(b.code, on === true)} aria-label={`Bolsa ${b.code}`} />
                                    <span>
                                        <span className="font-mono">{b.code}</span> · {MATERIALS[b.material] ?? b.material}
                                    </span>
                                </label>
                                {line && (
                                    <div className="grid grid-cols-2 gap-2 mt-3">
                                        <div className="space-y-1">
                                            <Label htmlFor={`kg-${b.code}`}>Peso en tu báscula (kg)</Label>
                                            <Input id={`kg-${b.code}`} inputMode="decimal" value={line.kg} onChange={(e) => edit(b.code, "kg", e.target.value)} />
                                        </div>
                                        <div className="space-y-1">
                                            <Label htmlFor={`cop-${b.code}`}>Pagado ($)</Label>
                                            <Input id={`cop-${b.code}`} inputMode="numeric" value={line.amount_cop} onChange={(e) => edit(b.code, "amount_cop", e.target.value.replace(/\D/g, ""))} />
                                        </div>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            <div className="mt-4 space-y-2">
                <Label htmlFor="purchase-photo">Foto del tiquete</Label>
                <Input id="purchase-photo" type="file" accept="image/*" capture="environment" onChange={(e) => pickPhoto(e.target.files?.[0])} />
                {photo && <img src={photo.previewUrl} alt="Foto del tiquete" className="max-h-48 rounded-lg border border-gray-100" />}
                {!photo && (
                    <p className="text-xs text-eco-forest/60 flex items-center gap-1">
                        <Camera className="h-3 w-3" /> Se necesita para que Zyrcle pueda revisar la compra.
                    </p>
                )}
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-eco-forest">
                    Total: <strong>{pesos(total)}</strong>
                </p>
                <Button onClick={send} disabled={busy || !valid}>
                    <Send className="h-4 w-4 mr-2" /> Enviar a Zyrcle
                </Button>
            </div>
        </Section>
    );
}
