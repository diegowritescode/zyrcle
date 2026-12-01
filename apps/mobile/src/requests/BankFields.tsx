import type { BankAccountIn } from "@zyrcle/client";
import { StyleSheet, View } from "react-native";
import { Field } from "@/ui/Field";
import { Chip } from "@/ui/kit";
import { Text } from "@/ui/Text";
import { colors, space } from "@/ui/theme";
import { FIELD_LABELS, MAX_LENGTH, type BankDraft, type BankField, type FieldErrors } from "./form";

/** One choice among a few, with a label like a Field's and its mistake under it. The chips wrap,
 * so long names fit on a narrow phone. `optional`: tapping the chosen one clears it. */
export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
  optional = false,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T | null) => void;
  error?: string;
  optional?: boolean;
}) {
  return (
    <View style={{ gap: space(1) }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chips}>
        {options.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            selected={o.value === value}
            onPress={() => onChange(optional && o.value === value ? null : o.value)}
          />
        ))}
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const ACCOUNT_TYPES: { value: BankAccountIn["account_type"]; label: string }[] = [
  { value: "ahorros", label: "Ahorros" },
  { value: "corriente", label: "Corriente" },
];

const ID_TYPES: { value: BankAccountIn["holder_id_type"]; label: string }[] = [
  { value: "CC", label: "Cédula" },
  { value: "CE", label: "Cédula de extranjería" },
  { value: "NIT", label: "NIT" },
  { value: "PP", label: "Pasaporte" },
];

/** The bank account Zyrcle transfers pesos to (docs/adr/0052): the request form and the shop. */
export function BankFields({
  value,
  onChange,
  errors,
}: {
  value: BankDraft;
  onChange: (value: BankDraft) => void;
  errors: FieldErrors<BankField>;
}) {
  const set = <K extends BankField>(key: K, v: BankDraft[K]) => onChange({ ...value, [key]: v });
  return (
    <View style={{ gap: space(3) }}>
      <Field
        label={FIELD_LABELS.bank}
        value={value.bank}
        onChangeText={(t) => set("bank", t)}
        placeholder="Ej.: Bancolombia, Davivienda"
        maxLength={MAX_LENGTH.bank}
        autoCapitalize="words"
        error={errors.bank}
      />
      <Choices
        label={FIELD_LABELS.account_type}
        options={ACCOUNT_TYPES}
        value={value.account_type}
        onChange={(v) => set("account_type", v)}
        error={errors.account_type}
      />
      <Field
        label={FIELD_LABELS.number}
        value={value.number}
        onChangeText={(t) => set("number", t)}
        keyboardType="number-pad"
        maxLength={MAX_LENGTH.number}
        autoComplete="off"
        error={errors.number}
      />
      <Field
        label={FIELD_LABELS.holder_name}
        hint="Como aparece en el banco."
        value={value.holder_name}
        onChangeText={(t) => set("holder_name", t)}
        maxLength={MAX_LENGTH.holder_name}
        autoCapitalize="words"
        error={errors.holder_name}
      />
      <Choices
        label={FIELD_LABELS.holder_id_type}
        options={ID_TYPES}
        value={value.holder_id_type}
        onChange={(v) => set("holder_id_type", v)}
        error={errors.holder_id_type}
      />
      <Field
        label={FIELD_LABELS.holder_id}
        value={value.holder_id}
        onChangeText={(t) => set("holder_id", t)}
        keyboardType={value.holder_id_type === "PP" ? "default" : "number-pad"}
        autoCapitalize="characters"
        maxLength={MAX_LENGTH.holder_id}
        autoComplete="off"
        error={errors.holder_id}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "600", color: colors.textSoft },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space(2) },
  error: { fontSize: 12, color: colors.danger },
});
