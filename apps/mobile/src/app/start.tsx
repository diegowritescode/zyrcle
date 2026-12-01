import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { Square, SquareCheck } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { WEB_URL } from "@/lib/config";
import { choicesFor, formsToOpen, type Choice } from "@/requests/firstScreen";
import { useMarkFirstScreenSeen, useParts } from "@/requests/useFirstScreen";
import { Body, Button, Card, Muted, Title } from "@/ui/kit";
import { Screen } from "@/ui/Screen";
import { Text } from "@/ui/Text";
import { colors, radius, space } from "@/ui/theme";

const CHOICES: Record<Choice, { title: string; text: string }> = {
  recycle: {
    title: "Reciclar y ganar",
    text: "Deposita en los contenedores y recibe ZYR para gastar en las tiendas del campus.",
  },
  collector: {
    title: "Recolectar",
    text: "Vacía los contenedores de tu institución.",
  },
  merchant: {
    title: "Tengo una tienda",
    text: "Cobra en ZYR en tu tienda del campus y cámbialos a pesos.",
  },
};

/**
 * The first screen after signing in on a phone, before Inicio (docs/adr/0052): what the person
 * came for. Collecting and selling open their request forms; the team reviews each one, so the
 * app never gives a part by itself. Shown once per phone: remembered as soon as it opens.
 */
export default function Start() {
  const parts = useParts();
  const markSeen = useMarkFirstScreenSeen();
  const [chosen, setChosen] = useState<Choice[]>([]);

  useEffect(() => {
    markSeen();
  }, [markSeen]);

  const toggle = (c: Choice) => setChosen((now) => (now.includes(c) ? now.filter((x) => x !== c) : [...now, c]));

  const go = () => {
    const forms = formsToOpen(chosen, parts);
    router.replace("/");
    if (forms.length > 0) {
      router.push({ pathname: "/request", params: { kind: forms[0], ...(forms[1] ? { next: forms[1] } : {}) } });
    }
  };

  return (
    <Screen>
      <View style={{ gap: space(2), paddingTop: space(6) }}>
        <Title>¿Qué quieres hacer en Zyrcle?</Title>
        <Body>Elige una o varias opciones.</Body>
      </View>

      <View style={{ gap: space(3) }}>
        {choicesFor(parts).map((c) => {
          const on = chosen.includes(c);
          return (
            <Pressable
              key={c}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={CHOICES[c].title}
              onPress={() => toggle(c)}
              style={({ pressed }) => [styles.choice, on && styles.choiceOn, pressed && { opacity: 0.85 }]}
            >
              {on ? <SquareCheck color={colors.emerald} size={26} /> : <Square color={colors.muted} size={26} />}
              <View style={{ flex: 1, gap: space(1) }}>
                <Text style={styles.choiceTitle}>{CHOICES[c].title}</Text>
                <Text style={styles.choiceText}>{CHOICES[c].text}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <Card style={{ gap: space(2), paddingVertical: space(4) }}>
        <Body>
          Recolectar y tener una tienda se piden con una solicitud. El equipo de Zyrcle la revisa y te avisa: hasta
          entonces, tu cuenta sigue igual.
        </Body>
      </Card>

      <View style={{ gap: space(2) }}>
        <Button title="Continuar" disabled={chosen.length === 0} onPress={go} />
        <Button title="Ahora no" variant="outline" onPress={() => router.replace("/")} />
      </View>

      <Muted style={{ textAlign: "center" }}>
        ¿Representas una institución o un centro de acopio? Pídelo en la web:{" "}
        <Text accessibilityRole="link" style={styles.link} onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/solicitud/institucion`)}>
          institución
        </Text>{" "}
        o{" "}
        <Text accessibilityRole="link" style={styles.link} onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/solicitud/centro`)}>
          centro de acopio
        </Text>
        .
      </Muted>
    </Screen>
  );
}

const styles = StyleSheet.create({
  choice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space(3),
    padding: space(4),
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  choiceOn: { borderColor: colors.emerald, backgroundColor: colors.emeraldTint },
  choiceTitle: { fontSize: 17, fontWeight: "700", color: colors.forestDark },
  choiceText: { fontSize: 14, lineHeight: 20, color: colors.textSoft },
  link: { color: colors.emeraldDark, fontWeight: "600", textDecorationLine: "underline" },
});
