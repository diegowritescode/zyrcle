import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { CheckCircle2, Send } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { api } from "@/lib/api";
import { Choices, BankFields } from "@/requests/BankFields";
import type { Part } from "@/requests/firstScreen";
import {
  buildRequest,
  emptyDraft,
  FIELD_LABELS,
  firstErrorField,
  MAX_LENGTH,
  REQUEST_FIELD_ORDER,
  requestErrorMessage,
  type BankDraft,
  type BankField,
  type FieldErrors,
  type RequestDraft,
  type RequestField,
} from "@/requests/form";
import { Field } from "@/ui/Field";
import { Body, Button, Card, Heading, Muted, Notice } from "@/ui/kit";
import { Screen } from "@/ui/Screen";
import { colors, space } from "@/ui/theme";
import { useWallet } from "@/wallet/context";

const COPY: Record<Part, { title: string; heading: string; intro: string }> = {
  collector: {
    title: "Quiero recolectar",
    heading: "Pedir ser recolector",
    intro: "Los recolectores vacían los contenedores en bolsas que pesa el propio contenedor.",
  },
  merchant: {
    title: "Tengo una tienda",
    heading: "Registrar tu tienda",
    intro: "Tu tienda cobra en ZYR con un QR y cambia el saldo a pesos con Zyrcle.",
  },
};

const ANY = "any";

/**
 * Ask to collect or to sell (docs/adr/0052), from Cuenta or after the first screen. The request
 * goes to the team, who approve or reject it in the console: nothing changes in the account until
 * then. `next` is the second form chosen on the first screen, opened after this one.
 */
export default function Request() {
  const params = useLocalSearchParams<{ kind?: string; next?: string }>();
  const kind: Part = params.kind === "merchant" ? "merchant" : "collector";
  const next: Part | null = params.next === "merchant" && kind === "collector" ? "merchant" : null;
  // A fresh form for each kind, also when the second form replaces the first.
  return <RequestForm key={kind} kind={kind} next={next} />;
}

function RequestForm({ kind, next }: { kind: Part; next: Part | null }) {
  const { ensureToken } = useWallet();
  const queryClient = useQueryClient();
  const options = useQuery({ queryKey: ["requestOptions"], queryFn: api.requestOptions, staleTime: 60_000 });
  const [draft, setDraft] = useState<RequestDraft>(emptyDraft);
  const [errors, setErrors] = useState<FieldErrors<RequestField>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  /** Change a field and clear its mistake, if it had one. */
  const set = <K extends keyof RequestDraft>(key: K, v: RequestDraft[K]) => {
    const changed: RequestField[] =
      key === "bank"
        ? (Object.keys(v as BankDraft) as BankField[]).filter((f) => (v as BankDraft)[f] !== draft.bank[f])
        : [key as RequestField];
    setDraft((d) => ({ ...d, [key]: v }));
    if (changed.some((f) => errors[f])) {
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([f]) => !changed.includes(f as RequestField))));
    }
  };

  const submit = async () => {
    if (!options.data) return;
    const built = buildRequest(kind, draft, options.data);
    if ("errors" in built) {
      setErrors(built.errors);
      const first = firstErrorField(built.errors, REQUEST_FIELD_ORDER);
      setError(first ? `Revisa «${FIELD_LABELS[first]}»: ${built.errors[first]}` : null);
      return;
    }
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      await api.askForPart(await ensureToken(), built.body);
      await queryClient.invalidateQueries({ queryKey: ["requests"] });
      setSent(true);
    } catch (e) {
      const failed = requestErrorMessage(e, kind);
      setError(failed.message);
      if (failed.field) setErrors({ [failed.field]: failed.message });
    } finally {
      setBusy(false);
    }
  };

  const copy = COPY[kind];
  const header = <Stack.Screen options={{ title: copy.title }} />;

  if (sent) {
    return (
      <Screen>
        {header}
        <Card style={{ gap: space(3), alignItems: "center" }}>
          <CheckCircle2 color={colors.emerald} size={48} />
          <Heading style={{ textAlign: "center" }}>Recibimos tu solicitud.</Heading>
          <Body style={{ textAlign: "center" }}>El equipo de Zyrcle la revisa y te avisa.</Body>
          <Muted style={{ textAlign: "center" }}>Puedes ver cómo va en Cuenta.</Muted>
          <View style={{ alignSelf: "stretch", gap: space(2) }}>
            {next ? (
              <>
                <Button
                  title="Seguir con tu tienda"
                  onPress={() => router.replace({ pathname: "/request", params: { kind: next } })}
                />
                <Button title="Ahora no" variant="outline" onPress={() => router.back()} />
              </>
            ) : (
              <Button title="Listo" onPress={() => router.back()} />
            )}
          </View>
        </Card>
      </Screen>
    );
  }

  const o = options.data;
  const host = o?.hosts.find((h) => h.id === draft.host_id);

  return (
    <Screen keyboard>
      {header}
      <Card style={{ gap: space(2) }}>
        <Heading>{copy.heading}</Heading>
        <Body>{copy.intro}</Body>
        <Muted>El equipo de Zyrcle revisa tu solicitud y te avisa. Mientras tanto, tu cuenta sigue igual.</Muted>
      </Card>

      {!o ? (
        options.isError ? (
          <>
            <Notice text="No pudimos cargar el formulario. Revisa tu conexión." />
            <Button title="Intentar de nuevo" variant="outline" onPress={() => options.refetch()} />
          </>
        ) : (
          <Muted>Cargando…</Muted>
        )
      ) : (
        <>
          <Card style={{ gap: space(3) }}>
            <Heading>{kind === "merchant" ? "Quién la atiende" : "Tus datos"}</Heading>
            <Field
              label={FIELD_LABELS.name}
              value={draft.name}
              onChangeText={(t) => set("name", t)}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              maxLength={MAX_LENGTH.name}
              error={errors.name}
            />
            <Field
              label={FIELD_LABELS.phone}
              hint="Para que el equipo te contacte."
              value={draft.phone}
              onChangeText={(t) => set("phone", t)}
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              maxLength={MAX_LENGTH.phone}
              error={errors.phone}
            />
            {kind === "collector" && (
              <Choices
                label="¿Para qué institución?"
                options={[{ value: ANY, label: "Cualquiera" }, ...o.hosts.map((h) => ({ value: h.id, label: h.name }))]}
                value={draft.host_id ?? ANY}
                onChange={(v) => set("host_id", v === ANY ? null : v)}
                error={errors.host_id}
              />
            )}
          </Card>

          {kind === "merchant" && (
            <Card style={{ gap: space(3) }}>
              <Heading>Tu tienda</Heading>
              <Field
                label={FIELD_LABELS.store_name}
                value={draft.store_name}
                onChangeText={(t) => set("store_name", t)}
                maxLength={MAX_LENGTH.store_name}
                error={errors.store_name}
              />
              <Field
                label={FIELD_LABELS.nit}
                value={draft.nit}
                onChangeText={(t) => set("nit", t)}
                keyboardType="numbers-and-punctuation"
                maxLength={MAX_LENGTH.nit}
                autoComplete="off"
                error={errors.nit}
              />
              {o.hosts.length === 0 ? (
                <Notice tone="warn" text="Todavía no hay instituciones en Zyrcle, así que aún no se pueden registrar tiendas." />
              ) : (
                <Choices
                  label="¿En qué institución queda?"
                  options={o.hosts.map((h) => ({ value: h.id, label: h.name }))}
                  value={draft.host_id}
                  onChange={(v) => {
                    set("host_id", v);
                    set("site_id", null);
                  }}
                  error={errors.host_id}
                />
              )}
              {host && host.sites.length > 0 && (
                <Choices
                  label="Sede (opcional)"
                  options={host.sites.map((s) => ({ value: s.id, label: s.name }))}
                  value={draft.site_id}
                  onChange={(v) => set("site_id", v)}
                  error={errors.site_id}
                  optional
                />
              )}
              <Field
                label={FIELD_LABELS.place}
                placeholder="Ej.: bloque 7, primer piso"
                value={draft.place}
                onChangeText={(t) => set("place", t)}
                maxLength={MAX_LENGTH.place}
                error={errors.place}
              />
              <Field
                label={FIELD_LABELS.hours}
                placeholder="Ej.: lunes a viernes, 7 a. m. a 6 p. m."
                value={draft.hours}
                onChangeText={(t) => set("hours", t)}
                maxLength={MAX_LENGTH.hours}
                error={errors.hours}
              />
              <Field
                label={FIELD_LABELS.offer}
                placeholder="Ej.: café, empanadas, papelería"
                value={draft.offer}
                onChangeText={(t) => set("offer", t)}
                maxLength={MAX_LENGTH.offer}
                error={errors.offer}
              />
            </Card>
          )}

          {kind === "merchant" && o.bank && (
            <Card style={{ gap: space(3) }}>
              <Heading>Cuenta para recibir pesos</Heading>
              <Muted>
                Cuando cambias ZYR a pesos, Zyrcle te transfiere a esta cuenta. Se guarda cifrada y solo se abre para
                hacerte la transferencia.
              </Muted>
              <BankFields value={draft.bank} onChange={(b) => set("bank", b)} errors={errors} />
            </Card>
          )}

          {error && <Notice text={error} />}
          <Button
            title="Enviar solicitud"
            icon={<Send color={colors.white} size={18} />}
            loading={busy}
            disabled={kind === "merchant" && o.hosts.length === 0}
            onPress={submit}
          />
        </>
      )}
    </Screen>
  );
}
