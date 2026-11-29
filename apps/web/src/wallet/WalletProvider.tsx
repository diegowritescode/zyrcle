import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createWalletClient, custom, getAddress, type Address } from "viem";
import type { PrivateKeyAccount } from "viem/accounts";
import { toast } from "sonner";
import { ApiError, buildSiweMessage, isFresh } from "@zyrcle/client";
import { api } from "@/lib/api";
import { addChainToWallet, balancePesos, candidateKey, injectedProvider, keepEmbeddedKey, peekEmbeddedAccount } from "@/lib/chain";
import { CHAIN_ID, SIWE_DOMAIN } from "@/lib/config";
import { NeedsSignIn, WalletContext, type Session, type Wallet, type WalletKind } from "./context";

const KIND_KEY = "zyrcle:wallet-kind";
const SESSION_KEY = "zyrcle:session";

function readStore<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStore(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked: the session lasts this visit */
  }
}

function freshSession(): Session | null {
  const s = readStore<Session>(SESSION_KEY);
  return s && isFresh(s.token) ? s : null;
}

/**
 * Who the visitor is (docs/adr/0050). Nobody until they sign in. They sign in with an emailed code
 * (a new address gets an account owned by a key created in this browser), or with their own
 * MetaMask or Core. An email session can look and deposit; paying needs the phone app.
 */
export function WalletProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(freshSession);
  const [embedded, setEmbedded] = useState<PrivateKeyAccount | null>(peekEmbeddedAccount);
  const [kind, setKind] = useState<WalletKind>(() => (readStore<string>(KIND_KEY) === "injected" ? "injected" : "embedded"));
  const [injectedAddress, setInjectedAddress] = useState<Address | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const pending = useRef<Promise<string> | null>(null);
  const queryClient = useQueryClient();
  const provider = injectedProvider();

  const save = useCallback((next: Session | null) => {
    writeStore(SESSION_KEY, next);
    setSession(next);
  }, []);

  // Restore a previously connected browser wallet without a popup (eth_accounts never prompts).
  useEffect(() => {
    if (!provider || kind !== "injected") return;
    createWalletClient({ transport: custom(provider) })
      .getAddresses()
      .then((accounts) => setInjectedAddress(accounts[0] ? getAddress(accounts[0]) : null))
      .catch(() => undefined);
  }, [provider, kind]);

  useEffect(() => {
    if (!provider) return;
    const onAccounts = (accounts: string[]) => {
      const next = accounts[0] ? getAddress(accounts[0]) : null;
      setInjectedAddress(next);
      // Another wallet is another person: their session is not this one.
      setSession((s) => {
        if (s?.via === "injected" && s.owner.toLowerCase() !== next?.toLowerCase()) {
          writeStore(SESSION_KEY, null);
          return null;
        }
        return s;
      });
    };
    provider.on("accountsChanged", onAccounts);
    return () => provider.removeListener("accountsChanged", onAccounts);
  }, [provider]);

  // Signing in or out in another tab applies here too.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSION_KEY) setSession(freshSession());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const siwe = useCallback(async (address: Address, sign: (message: string) => Promise<`0x${string}`>) => {
    const { nonce } = await api.nonce();
    const message = buildSiweMessage({ domain: SIWE_DOMAIN, address, chainId: CHAIN_ID, nonce, issuedAt: new Date() });
    return { message, signature: await sign(message) };
  }, []);

  const ensureToken = useCallback(async (): Promise<string> => {
    const current = freshSession();
    if (current) return current.token;
    if (kind === "injected" && provider && injectedAddress) {
      if (pending.current) return pending.current;
      pending.current = (async () => {
        setSigningIn(true);
        try {
          const client = createWalletClient({ account: injectedAddress, transport: custom(provider) });
          const proof = await siwe(injectedAddress, (message) => client.signMessage({ account: injectedAddress, message }));
          const r = await api.verify(proof.message, proof.signature);
          save({ token: r.token, via: "injected", email: null, account: r.address, owner: r.owner });
          return r.token;
        } finally {
          setSigningIn(false);
          pending.current = null;
        }
      })();
      return pending.current;
    }
    throw new NeedsSignIn();
  }, [kind, provider, injectedAddress, siwe, save]);

  const requestCode = useCallback((email: string) => api.emailCode(email), []);

  const signInWithCode = useCallback(
    async (email: string, code: string) => {
      // The key that would own a new account: this browser's, or a fresh one kept only if used.
      const fresh = embedded ? null : candidateKey();
      const key = embedded ?? fresh!.account;
      const proof = await siwe(key.address, (message) => key.signMessage({ message }));
      const r = await api.emailSignIn({ email, code, ...proof });
      if (r.via === "key" && fresh) {
        keepEmbeddedKey(fresh.key);
        setEmbedded(fresh.account);
      }
      setKind("embedded");
      writeStore(KIND_KEY, "embedded");
      save({ token: r.token, via: r.via, email: r.email, account: r.address, owner: r.owner });
      return { created: r.created };
    },
    [embedded, siwe, save],
  );

  const connectInjected = useCallback(async () => {
    if (!provider) {
      toast.error("No encontramos MetaMask ni Core", { description: "Instala una de las dos extensiones o entra con tu correo." });
      return false;
    }
    try {
      const accounts = await createWalletClient({ transport: custom(provider) }).requestAddresses();
      if (!accounts[0]) return false;
      setInjectedAddress(getAddress(accounts[0]));
      setKind("injected");
      writeStore(KIND_KEY, "injected");
      return true;
    } catch {
      toast.error("No se conectó la wallet", { description: "La solicitud fue rechazada." });
      return false;
    }
  }, [provider]);

  const signOut = useCallback(() => {
    save(null);
    setKind("embedded");
    writeStore(KIND_KEY, "embedded");
    queryClient.removeQueries({ queryKey: ["me"] });
  }, [save, queryClient]);

  const addChain = useCallback(async () => {
    if (!provider) return;
    try {
      await addChainToWallet(provider);
      toast.success("ZyrcleChain agregada a tu wallet");
    } catch {
      toast.error("La wallet no agregó la red");
    }
  }, [provider]);

  const account = (session?.account ?? null) as Address | null;

  const balance = useQuery({
    queryKey: ["balance", account],
    queryFn: () => balancePesos(account as Address),
    enabled: account !== null,
    refetchInterval: 15_000,
    retry: 1,
  });

  const refreshBalance = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["balance", account] });
  }, [queryClient, account]);

  // A token the API no longer accepts (expired, account moved, email changed) ends the session.
  const forgetIfRejected = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) save(null);
    },
    [save],
  );

  const value = useMemo<Wallet>(
    () => ({
      kind: kind === "injected" && injectedAddress ? "injected" : "embedded",
      session,
      address: kind === "injected" ? injectedAddress : (embedded?.address ?? null),
      account,
      hasInjected: provider !== null,
      balance: balance.data ?? null,
      ensureToken,
      signingIn,
      token: session?.token ?? null,
      requestCode,
      signInWithCode,
      connectInjected,
      signOut,
      addChain,
      refreshBalance,
      forgetIfRejected,
    }),
    [kind, injectedAddress, session, embedded, account, provider, balance.data, ensureToken, signingIn, requestCode, signInWithCode, connectInjected, signOut, addChain, refreshBalance, forgetIfRejected],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}
