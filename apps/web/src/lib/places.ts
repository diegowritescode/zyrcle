// Which parts of Zyrcle this browser is signed in to (docs/adr/0051), so the bar shows each person
// their own: the console to an operator, the portal to a collection center's staff, recycling to a
// participant. Before, every visitor saw "Consola de operación" and nobody saw the portal.
//
// The three sessions are separate on purpose (each audience has its own token and sign-in), so this
// only reads what each one already keeps in this browser. Nothing here grants anything: a stale or
// forged token in storage shows a link, and the page behind it asks the server, which says no.
import { useSyncExternalStore } from "react";
import { isFresh } from "@zyrcle/client";

/** Where the console and the center portal keep their tokens (console/session.tsx, center/session.tsx). */
export const OPERATOR_TOKEN_KEY = "zyrcle-operator-token";
export const CENTER_TOKEN_KEY = "zyrcle-center-token";

const CHANGED = "zyrcle:sessions";

/** Called by a session store after it writes, so the bar updates in this tab ("storage" fires only in
 * the others). */
export function announceSessions(): void {
    try {
        window.dispatchEvent(new Event(CHANGED));
    } catch {
        /* no window: nothing to update */
    }
}

function signedIn(key: string, now = Date.now()): boolean {
    try {
        const token = window.localStorage.getItem(key);
        return !!token && isFresh(token, now);
    } catch {
        return false;
    }
}

// A string, so React compares snapshots by value and does not re-render on every read.
function snapshot(): string {
    return `${signedIn(OPERATOR_TOKEN_KEY) ? "o" : ""}${signedIn(CENTER_TOKEN_KEY) ? "c" : ""}`;
}

function subscribe(onChange: () => void): () => void {
    window.addEventListener("storage", onChange);
    window.addEventListener(CHANGED, onChange);
    return () => {
        window.removeEventListener("storage", onChange);
        window.removeEventListener(CHANGED, onChange);
    };
}

export function useStaffSessions(): { operator: boolean; center: boolean } {
    const s = useSyncExternalStore(subscribe, snapshot, () => "");
    return { operator: s.includes("o"), center: s.includes("c") };
}

export type Place = { to: string; label: string };

/** The bar's links for whoever is signed in here, in the order they appear. */
export function placesFor(who: { participant: boolean; operator: boolean; center: boolean }): Place[] {
    const places: Place[] = [];
    if (who.participant) places.push({ to: "/recycling", label: "Reciclar" });
    if (who.center) places.push({ to: "/center", label: "Portal del centro" });
    if (who.operator) places.push({ to: "/console", label: "Consola" });
    return places;
}
