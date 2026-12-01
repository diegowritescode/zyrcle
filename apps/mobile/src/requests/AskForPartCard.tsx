import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Store, Truck } from "lucide-react-native";
import { View } from "react-native";
import { api } from "@/lib/api";
import { Body, Button, Card, Heading, Notice } from "@/ui/kit";
import { colors, space } from "@/ui/theme";
import { useWallet } from "@/wallet/context";
import type { Part, Parts } from "./firstScreen";
import { partState, partStateLine } from "./status";

const BUTTON: Record<Part, { title: string; icon: React.ReactNode }> = {
  collector: { title: "Quiero recolectar", icon: <Truck color={colors.forest} size={18} /> },
  merchant: { title: "Tengo una tienda", icon: <Store color={colors.forest} size={18} /> },
};

/**
 * Cuenta's way to ask for a part (docs/adr/0052): the same two choices as the first screen, with
 * the state of the last request of each. Hidden once the account has both parts; a part it has
 * shows its own card above ("Abrir recolección", "Abrir comercio").
 */
export function AskForPartCard({ parts }: { parts: Parts | null }) {
  const { token } = useWallet();
  const requests = useQuery({
    queryKey: ["requests", token],
    queryFn: () => api.myRequests(token!),
    enabled: token !== null,
    refetchInterval: 60_000,
  });
  if (!parts || (parts.collector && parts.merchant)) return null;

  return (
    <Card style={{ gap: space(3) }}>
      <Heading>Recolectar o vender</Heading>
      <Body>Pide recolectar para tu institución o registra tu tienda del campus. El equipo de Zyrcle revisa cada solicitud.</Body>
      {(["collector", "merchant"] as const).map((part) => {
        const state = partState(part, parts[part], requests.data);
        if (state.kind === "has") return null;
        const line = partStateLine(part, state);
        return (
          <View key={part} style={{ gap: space(2) }}>
            {line && <Notice text={line} tone={state.kind === "rejected" ? "warn" : "info"} />}
            {state.kind !== "pending" && (
              <Button
                title={BUTTON[part].title}
                variant="outline"
                icon={BUTTON[part].icon}
                onPress={() => router.push({ pathname: "/request", params: { kind: part } })}
              />
            )}
          </View>
        );
      })}
    </Card>
  );
}
