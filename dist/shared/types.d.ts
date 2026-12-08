/** A checkout as the payments API returns it (GET /api/v1/checkouts/{id}, and inside webhooks). */
export interface Checkout {
    id: string;
    status: "open" | "paid" | "expired";
    checkoutUrl: string;
    /** Two decimals, US dollars, for example "25.00". */
    amount: string;
    currency: "USD";
    orderReference: string;
    description: string;
    paidAt: string | null;
    method: string | null;
    expiresAt: string;
    metadata: Record<string, unknown> | null;
}
export interface WebhookEvent {
    /** The event id: the same on every retry of this event. Use it to ignore duplicates. */
    id: string;
    type: "checkout.paid" | "checkout.expired";
    version: number;
    createdAt: string;
    checkout: Checkout;
}
/** A checkout id as the API issues them: "co_" and 32 hex characters. */
export declare const CHECKOUT_ID_PATTERN: RegExp;
