/** The collection center portal's API (docs/adr/0048). Every call carries the staff member's
 * session token, which only opens the portal's routes. */
import { apiCaller, json, type CenterPurchase } from "@/console/api";

export interface CenterMe {
    name: string;
    email: string;
    center: { id: string; name: string };
}

/** A sealed bag the center can buy: code and material only, never Zyrcle's weight. */
export interface BuyableBag {
    code: string;
    material: string;
    sealed_at: string | null;
}

export interface PurchaseIn {
    ticket_ref: string;
    bought_on: string;
    lines: { bag: string; buyer_g: number; amount_cop: number }[];
    photo: { image_base64: string; media_type: "image/jpeg" };
}

export function centerApi(token: string | null, onUnauthorized: () => void) {
    const call = apiCaller(token, onUnauthorized);
    return {
        requestCode: (email: string) => call<{ sent_to: string; resend_in_s: number }>("/v1/center/login/code", json("POST", { email })),
        login: (email: string, code: string) => call<{ token: string }>("/v1/center/login", json("POST", { email, code })),
        me: () => call<CenterMe>("/v1/center/me"),
        bags: () => call<BuyableBag[]>("/v1/center/bags"),
        purchases: () => call<CenterPurchase[]>("/v1/center/purchases"),
        submit: (body: PurchaseIn) => call<CenterPurchase>("/v1/center/purchases", json("POST", body)),
    };
}

export type CenterApi = ReturnType<typeof centerApi>;
