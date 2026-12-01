import { useQueryClient } from "@tanstack/react-query";
import type { BankAccountView } from "@zyrcle/client";
import { Landmark } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { api } from "@/lib/api";
import { BankFields } from "@/requests/BankFields";
import { buildBank, emptyBank, firstErrorField, FIELD_LABELS, requestErrorMessage, type BankDraft, type BankField, type FieldErrors } from "@/requests/form";
import { Body, Button, Card, Heading, Muted, Notice } from "@/ui/kit";
import { colors, space } from "@/ui/theme";
import { useWallet } from "@/wallet/context";

const BANK_ORDER: readonly BankField[] = ["bank", "account_type", "number", "holder_name", "holder_id_type", "holder_id"];
const TYPE: Record<BankAccountView["account_type"], string> = { ahorros: "Ahorros", corriente: "Corriente" };

/** "Bancolombia · Ahorros · •••• 1234": which account it is, never the number. */
export function bankLabel(b: BankAccountView): string {
  return `${b.bank} · ${TYPE[b.account_type]} · •••• ${b.last4}`;
}

/** "Bancolombia de ahorros terminada en 1234", to say it inside a sentence. */
export function bankSentence(b: BankAccountView): string {
  return `${b.bank} ${b.account_type === "ahorros" ? "de ahorros" : "corriente"} terminada en ${b.last4}`;
}

/**
 * The account Zyrcle transfers a merchant's pesos to (docs/adr/0052): the last four digits only.
 * It can be changed here when the server takes bank accounts (`canChange`, its bank key is set).
 */
export function MerchantBankCard({
  account,
  loading,
  canChange,
}: {
  account: BankAccountView | null | undefined;
  loading: boolean;
  canChange: boolean;
}) {
  const { ensureToken } = useWallet();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<BankDraft>(emptyBank);
  const [errors, setErrors] = useState<FieldErrors<BankField>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = (next: BankDraft) => {
    const changed = BANK_ORDER.filter((f) => next[f] !== draft[f]);
    setDraft(next);
    if (changed.some((f) => errors[f])) {
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([f]) => !changed.includes(f as BankField))));
    }
  };

  const save = async () => {
    const built = buildBank(draft);
    if ("errors" in built) {
      setErrors(built.errors);
      const first = firstErrorField(built.errors, BANK_ORDER);
      setError(first ? `Revisa «${FIELD_LABELS[first]}»: ${built.errors[first]}` : null);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.setMerchantBank(await ensureToken(), built.bank);
      await queryClient.invalidateQueries({ queryKey: ["merchantBank"] });
      setEditing(false);
      setDraft(emptyBank());
      setErrors({});
    } catch (e) {
      const failed = requestErrorMessage(e);
      setError(failed.message);
      if (failed.field && BANK_ORDER.includes(failed.field as BankField)) setErrors({ [failed.field]: failed.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: space(3) }}>
      <Heading>Cuenta para recibir pesos</Heading>
      {loading ? (
        <Muted>Cargando…</Muted>
      ) : account ? (
        <View style={{ gap: space(1) }}>
          <Body>{bankLabel(account)}</Body>
          <Muted>A nombre de {account.holder_name}</Muted>
        </View>
      ) : (
        <Body>Aún no tienes cuenta registrada.</Body>
      )}
      {!loading && !canChange && (
        <Muted>Por ahora la cuenta no se puede cambiar desde la app. Escríbele al equipo de Zyrcle si necesitas cambiarla.</Muted>
      )}
      {canChange && !editing && (
        <Button
          title={account ? "Cambiar la cuenta" : "Registrar una cuenta"}
          variant="outline"
          icon={<Landmark color={colors.forest} size={18} />}
          onPress={() => setEditing(true)}
        />
      )}
      {canChange && editing && (
        <>
          <Muted>Se guarda cifrada y solo se abre para hacerte la transferencia.</Muted>
          <BankFields value={draft} onChange={change} errors={errors} />
          {error && <Notice text={error} />}
          <Button title="Guardar la cuenta" loading={busy} onPress={save} />
          <Button
            title="Cancelar"
            variant="outline"
            onPress={() => {
              setEditing(false);
              setDraft(emptyBank());
              setErrors({});
              setError(null);
            }}
          />
        </>
      )}
    </Card>
  );
}
