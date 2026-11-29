import { createContext, useContext } from "react";
import type { CenterApi } from "./api";

export interface CenterSession {
    token: string | null;
    api: CenterApi;
    signIn: (token: string) => void;
    signOut: () => void;
}

export const CenterContext = createContext<CenterSession | null>(null);

export function useCenter(): CenterSession {
    const value = useContext(CenterContext);
    if (!value) throw new Error("useCenter outside CenterSessionProvider");
    return value;
}
