import { createContext, useContext } from "react";
import type { Address } from "viem";
import type { CodeSent } from "@zyrcle/client";

export type WalletKind = "embedded" | "injected";

/** A signed-in participant (docs/adr/0050). `via` says how: an emailed code on an account whose key
 * lives elsewhere ("email"), this browser's key ("key"), or MetaMask or Core ("injected"). */
export interface Session {
  token: string;
  via: "email" | "key" | "injected";
  email: string | null;
  /** Where their ZYR lives. */
  account: string;
  /** The key that owns the account. */
  owner: string;
}

/** Thrown by `ensureToken` when nobody is signed in: the page sends them to /entrar. */
export class NeedsSignIn extends Error {
  constructor() {
    super("sign in first");
    this.name = "NeedsSignIn";
  }
}

export interface Wallet {
  kind: WalletKind;
  session: Session | null;
  /** The key this browser can sign with (its own or MetaMask/Core), if any. */
  address: Address | null;
  /** Where the participant's ZYR lives, once signed in. */
  account: Address | null;
  /** Browser wallet extension available (MetaMask, Core). */
  hasInjected: boolean;
  /** ZYR balance in pesos; null while loading, signed out, or if the chain is unreachable. */
  balance: number | null;
  /** The session token, signing in with MetaMask or Core first if that is how they entered;
   * throws NeedsSignIn when nobody is signed in. */
  ensureToken: () => Promise<string>;
  signingIn: boolean;
  token: string | null;
  requestCode: (email: string) => Promise<CodeSent>;
  signInWithCode: (email: string, code: string) => Promise<{ created: boolean }>;
  connectInjected: () => Promise<boolean>;
  signOut: () => void;
  addChain: () => Promise<void>;
  refreshBalance: () => void;
  forgetIfRejected: (e: unknown) => void;
}

export const WalletContext = createContext<Wallet | null>(null);

export function useWallet(): Wallet {
  const wallet = useContext(WalletContext);
  if (!wallet) throw new Error("useWallet must be used inside <WalletProvider>");
  return wallet;
}
