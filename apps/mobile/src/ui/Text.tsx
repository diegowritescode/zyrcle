// Text and TextInput in the platform's type (docs/adr/0049). Styles keep saying fontWeight as
// before; these pick the bundled family for it, since custom fonts cannot be bolded on Android.
// React 19 passes `ref` as a plain prop, so it reaches the native component through `props`.
import type { ComponentProps } from "react";
import { StyleSheet, Text as RNText, TextInput as RNTextInput, type StyleProp, type TextStyle } from "react-native";
import { familyFor } from "./fonts";

function typed(style: StyleProp<TextStyle>): StyleProp<TextStyle> {
  const flat = StyleSheet.flatten(style) ?? {};
  if (flat.fontFamily) return style;
  return [style, { fontFamily: familyFor(flat.fontWeight), fontWeight: "normal" }];
}

export function Text({ style, ...props }: ComponentProps<typeof RNText>) {
  return <RNText {...props} style={typed(style)} />;
}

export function TextInput({ style, ...props }: ComponentProps<typeof RNTextInput>) {
  return <RNTextInput {...props} style={typed(style)} />;
}
