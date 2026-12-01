import { Redirect, Tabs } from "expo-router";
import { CalendarClock, History, House, Wallet } from "lucide-react-native";
import { ActivityIndicator, View } from "react-native";
import { useFirstScreen } from "@/requests/useFirstScreen";
import { fonts } from "@/ui/fonts";
import { colors } from "@/ui/theme";

export default function TabsLayout() {
  // The first time an account signs in on this phone, "¿Qué quieres hacer en Zyrcle?" comes before
  // Inicio (docs/adr/0052). On later launches the wait is only the read of the phone's flag.
  const first = useFirstScreen();
  if (first === "show") return <Redirect href="/start" />;
  if (first === "wait") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.emerald} />
      </View>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.emerald,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fonts.bodySemi },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Inicio", tabBarIcon: ({ color, size }) => <House color={color} size={size} /> }} />
      <Tabs.Screen
        name="turns"
        options={{ title: "Turnos", tabBarIcon: ({ color, size }) => <CalendarClock color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="history"
        options={{ title: "Depósitos", tabBarIcon: ({ color, size }) => <History color={color} size={size} /> }}
      />
      <Tabs.Screen name="account" options={{ title: "Cuenta", tabBarIcon: ({ color, size }) => <Wallet color={color} size={size} /> }} />
    </Tabs>
  );
}
