// The Zyrcle mark and logo (docs/adr/0049): a Z drawn as a circle cut by a diagonal, with the lime
// dot that closes the cycle. Same geometry as the web (apps/web/src/lib/brand.ts).
import Svg, { Circle, Path } from "react-native-svg";
import { StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { fonts } from "./fonts";
import { colors } from "./theme";

const Z_PATH = "M15.46 16.02A23 23 0 0 1 48.54 16.02L15.46 47.98A23 23 0 0 0 48.54 47.98";

export function BrandMark({ size = 36, color = colors.forestDark }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessible={false}>
      <Path d={Z_PATH} fill="none" stroke={color} strokeWidth={7.6} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={7.5} cy={32} r={4.8} fill={colors.lime} />
    </Svg>
  );
}

export function BrandLogo({ size = 34 }: { size?: number }) {
  return (
    <View style={styles.row} accessibilityRole="header" accessibilityLabel="Zyrcle">
      <BrandMark size={size} />
      <Text style={[styles.word, { fontSize: size * 0.72 }]}>zyrcle</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  word: { fontFamily: fonts.display, color: "#102117", letterSpacing: -0.8 },
});
