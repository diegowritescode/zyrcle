import "@/lib/polyfills";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { RetiredGate } from "@/account/RetiredGate";
import { fontAssets, fonts } from "@/ui/fonts";
import { colors } from "@/ui/theme";
import { NotificationsProvider } from "@/notifications/NotificationsProvider";
import { WalletProvider } from "@/wallet/WalletProvider";
import { startErrorReports } from "@/lib/errorReports";

startErrorReports();
// Keep the splash up until the bundled fonts are ready, so no screen draws in the system font first.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5_000, refetchOnWindowFocus: false } },
});

export default function RootLayout() {
  const [loaded, failed] = useFonts(fontAssets);
  const ready = loaded || !!failed; // a font that fails to load falls back to the system's
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);
  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <WalletProvider>
        <NotificationsProvider>
          <StatusBar style="dark" />
          <RetiredGate>
          <Stack
            screenOptions={{
              headerTintColor: colors.forest,
              headerStyle: { backgroundColor: colors.background },
              headerShadowVisible: false,
              headerTitleStyle: { fontFamily: fonts.displayBold, color: colors.forestDark },
              contentStyle: { backgroundColor: colors.background },
              headerBackButtonDisplayMode: "minimal",
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="scan" options={{ title: "Escanear contenedor", presentation: "modal" }} />
            <Stack.Screen name="deposit" options={{ title: "Reciclar" }} />
            <Stack.Screen name="c/[containerId]" options={{ headerShown: false }} />
            <Stack.Screen name="recover" options={{ title: "Recuperar tu cuenta" }} />
            <Stack.Screen name="collect" options={{ title: "Recolección" }} />
            <Stack.Screen name="pay" options={{ title: "Pagar" }} />
            <Stack.Screen name="shop" options={{ title: "Comercio" }} />
            <Stack.Screen name="spend" options={{ title: "Dónde gastar" }} />
            <Stack.Screen name="start" options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="request" options={{ title: "Solicitud" }} />
          </Stack>
          </RetiredGate>
        </NotificationsProvider>
      </WalletProvider>
    </QueryClientProvider>
  );
}
