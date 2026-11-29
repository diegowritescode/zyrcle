import { useQuery } from "@tanstack/react-query";
import { grams, pesos } from "@zyrcle/client";
import { Badge } from "@/components/ui/badge";
import { Empty, Loading, Section } from "@/components/console/shared";
import { useCenter } from "@/center/context";
import { STAGE } from "@/center/format";

/** The center's purchases and where each one is (docs/adr/0048). */
export function History() {
    const { api } = useCenter();
    const purchases = useQuery({ queryKey: ["center", "purchases"], queryFn: api.purchases, refetchInterval: 30_000 });

    return (
        <Section title="Tus compras" description="Lo que enviaste a Zyrcle y en qué va cada compra">
            {purchases.isLoading ? (
                <Loading />
            ) : (purchases.data ?? []).length === 0 ? (
                <Empty>Todavía no has enviado compras.</Empty>
            ) : (
                <ul className="space-y-3">
                    {(purchases.data ?? []).map((p) => (
                        <li key={p.id} className="rounded-lg border border-gray-100 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-medium text-eco-forest">
                                    Tiquete {p.ticket_ref} · {p.bought_on}
                                </p>
                                <Badge className={STAGE[p.stage].className}>{STAGE[p.stage].label}</Badge>
                            </div>
                            <p className="text-sm text-eco-forest/70 mt-1">
                                {p.lines.length} {p.lines.length === 1 ? "bolsa" : "bolsas"} ·{" "}
                                {grams(p.lines.reduce((sum, l) => sum + l.buyer_g, 0))} · {pesos(p.total_cop)}
                            </p>
                            {p.stage === "rejected" && p.reason && (
                                <p className="text-sm text-red-700 mt-2">
                                    Por qué: {p.reason}. Corrige y envíala de nuevo.
                                </p>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </Section>
    );
}
