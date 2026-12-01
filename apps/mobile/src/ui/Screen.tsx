import { HeaderHeightContext } from "expo-router/react-navigation";
import { useContext, type ReactNode } from "react";
import { KeyboardAvoidingView, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { colors, space } from "./theme";

/**
 * A scrolling page on the dashboards' gray background, with optional pull-to-refresh.
 *
 * `keyboard`: a page with a form. Since Expo 58 the Android app is edge-to-edge and the window no
 * longer shrinks for the keyboard, so inputs low on the page stayed under it. Expo's guide for it
 * without native code: a KeyboardAvoidingView with `padding` on both platforms, offset by the
 * navigation header above it. The padding shrinks the scroll view to the space above the keyboard,
 * and the scroll view keeps the focused input in that space.
 */
export function Screen({
  children,
  refreshing,
  onRefresh,
  edges = ["top"],
  keyboard = false,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: Edge[];
  keyboard?: boolean;
}) {
  const header = useContext(HeaderHeightContext) ?? 0;
  const scroll = (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.emerald} /> : undefined
      }
    >
      <View style={styles.inner}>{children}</View>
    </ScrollView>
  );
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {keyboard ? (
        <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={header} style={styles.safe}>
          {scroll}
        </KeyboardAvoidingView>
      ) : (
        scroll
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: space(4), paddingBottom: space(10) },
  inner: { gap: space(4), width: "100%", maxWidth: 560, alignSelf: "center" },
});
