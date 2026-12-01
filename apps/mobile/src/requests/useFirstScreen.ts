import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getSecret, setSecret } from "@/lib/secure";
import { useWallet } from "@/wallet/context";
import { FIRST_SCREEN_WAIT_MS, firstScreen, nothingToAsk, type FirstScreenDecision, type Parts } from "./firstScreen";

/** Kept in the phone's secure storage, like its key: it never leaves this phone, so the screen
 * shows once per phone, not once per account (docs/adr/0052). */
const SEEN_KEY = "zyrcle.firstScreen.seen";
const SEEN_QUERY = ["firstScreenSeen"] as const;

/** Whether this phone already showed the first screen; null while it is read. A flag that cannot
 * be read counts as seen: it could not be written either, and the screen would come back on every
 * launch. */
export function useFirstScreenSeen(): boolean | null {
  const q = useQuery({
    queryKey: SEEN_QUERY,
    queryFn: async () => (await getSecret(SEEN_KEY).catch(() => "unreadable")) !== null,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
  });
  return q.data ?? null;
}

/** Remember on this phone that the first screen was shown. */
export function useMarkFirstScreenSeen(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.setQueryData(SEEN_QUERY, true);
    setSecret(SEEN_KEY, new Date().toISOString()).catch(() => undefined);
  }, [queryClient]);
}

/** The signed-in account's parts; null until signed in and loaded. Same query as Inicio and Cuenta. */
export function useParts(): Parts | null {
  const { token } = useWallet();
  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api.me(token!),
    enabled: token !== null,
  });
  return me.data ? { collector: !!me.data.collector, merchant: !!me.data.merchant } : null;
}

/** Whether to open the first screen before Inicio (firstScreen.ts). */
export function useFirstScreen(): FirstScreenDecision {
  const seen = useFirstScreenSeen();
  const parts = useParts();
  const markSeen = useMarkFirstScreenSeen();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    if (seen !== false) return;
    const t = setTimeout(() => setGaveUp(true), FIRST_SCREEN_WAIT_MS);
    return () => clearTimeout(t);
  }, [seen]);

  // Someone who already collects and sells has nothing to choose: the screen is spent.
  const spent = seen === false && parts !== null && nothingToAsk(parts);
  useEffect(() => {
    if (spent) markSeen();
  }, [spent, markSeen]);

  return firstScreen({ seen, parts, gaveUp });
}
