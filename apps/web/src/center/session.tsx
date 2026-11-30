import { useCallback, useMemo, useState, type ReactNode } from "react";
import { centerApi } from "./api";
import { CenterContext } from "./context";
import { CENTER_TOKEN_KEY, announceSessions } from "@/lib/places";

/** A center staff member's session (docs/adr/0048): a working day, kept in this browser's
 * storage so a reload does not sign them out. */
const KEY = CENTER_TOKEN_KEY;

function read(): string | null {
    try {
        return window.localStorage.getItem(KEY);
    } catch {
        return null;
    }
}

function write(token: string | null) {
    try {
        if (token) window.localStorage.setItem(KEY, token);
        else window.localStorage.removeItem(KEY);
    } catch {
        // Private mode or blocked storage: the session simply lasts until the tab closes.
    }
    announceSessions();
}

export function CenterSessionProvider({ children }: { children: ReactNode }) {
    const [token, setToken] = useState<string | null>(read);
    const signIn = useCallback((t: string) => {
        write(t);
        setToken(t);
    }, []);
    const signOut = useCallback(() => {
        write(null);
        setToken(null);
    }, []);
    const api = useMemo(() => centerApi(token, signOut), [token, signOut]);
    const value = useMemo(() => ({ token, api, signIn, signOut }), [token, api, signIn, signOut]);
    return <CenterContext.Provider value={value}>{children}</CenterContext.Provider>;
}
