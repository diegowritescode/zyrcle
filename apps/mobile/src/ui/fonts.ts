/**
 * The platform's type (docs/adr/0049), bundled in the app so it works offline: Instrument Sans for
 * text, Bricolage Grotesque for headings and big figures, Instrument Serif italic for one accented
 * phrase, JetBrains Mono for codes and addresses. Android needs one family per weight, so the
 * names below are what styles use; ui/Text.tsx picks them from fontWeight.
 */
import { BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque/700Bold";
import { BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque/800ExtraBold";
import { InstrumentSans_400Regular } from "@expo-google-fonts/instrument-sans/400Regular";
import { InstrumentSans_500Medium } from "@expo-google-fonts/instrument-sans/500Medium";
import { InstrumentSans_600SemiBold } from "@expo-google-fonts/instrument-sans/600SemiBold";
import { InstrumentSans_700Bold } from "@expo-google-fonts/instrument-sans/700Bold";
import { InstrumentSerif_400Regular_Italic } from "@expo-google-fonts/instrument-serif/400Regular_Italic";
import { JetBrainsMono_400Regular } from "@expo-google-fonts/jetbrains-mono/400Regular";
import { JetBrainsMono_500Medium } from "@expo-google-fonts/jetbrains-mono/500Medium";

export const fontAssets = {
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  InstrumentSans_700Bold,
  InstrumentSerif_400Regular_Italic,
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
};

export const fonts = {
  body: "InstrumentSans_400Regular",
  bodyMedium: "InstrumentSans_500Medium",
  bodySemi: "InstrumentSans_600SemiBold",
  bodyBold: "InstrumentSans_700Bold",
  displayBold: "BricolageGrotesque_700Bold",
  display: "BricolageGrotesque_800ExtraBold",
  accent: "InstrumentSerif_400Regular_Italic",
  mono: "JetBrainsMono_400Regular",
  monoMedium: "JetBrainsMono_500Medium",
} as const;

/** The family for a fontWeight: 800 and up are headings and big figures, in the display face. */
export function familyFor(weight: string | number | undefined): string {
  switch (String(weight ?? "400")) {
    case "500":
      return fonts.bodyMedium;
    case "600":
      return fonts.bodySemi;
    case "700":
    case "bold":
      return fonts.bodyBold;
    case "800":
    case "900":
      return fonts.display;
    default:
      return fonts.body;
  }
}
