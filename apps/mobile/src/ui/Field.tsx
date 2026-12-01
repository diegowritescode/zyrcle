import { StyleSheet, View, type TextInputProps } from "react-native";
import { Text, TextInput } from "@/ui/Text";
import { colors, radius, space } from "./theme";

type FieldProps = TextInputProps & { label: string; hint?: string; error?: string };

/** A labelled text input in the app's style. A mistake shows in red under it, instead of the hint. */
export function Field({ label, hint, error, style, ...props }: FieldProps) {
  return (
    <View style={{ gap: space(1) }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        accessibilityHint={error}
        style={[styles.input, error ? styles.inputError : null, style]}
        {...props}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "600", color: colors.textSoft },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingHorizontal: space(3),
    fontSize: 16,
    color: colors.forestDark,
  },
  inputError: { borderColor: colors.danger },
  hint: { fontSize: 12, color: colors.muted },
  error: { fontSize: 12, color: colors.danger },
});
