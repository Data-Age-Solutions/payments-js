/** The checkout URL, only if it is https on exactly the payments origin (scheme, host and port); otherwise null. */
export declare function safeCheckoutUrl(candidate: unknown, paymentsOrigin: string): string | null;
export interface StartCheckoutOptions {
    /** Your checkout route, for example "/api/payments/checkout". */
    endpoint: string;
    /** What your route needs to price the order (for example { orderId }). Never an amount. */
    body: unknown;
    /** The payments service origin, for example "https://payments.example.com". */
    paymentsOrigin: string;
    fetch?: typeof fetch;
}
/** Asks your checkout route for a checkout and returns the hosted page's URL (checked), or throws a readable error. */
export declare function startCheckout(options: StartCheckoutOptions): Promise<string>;
/** Wraps a start function so a second call while the first is running does nothing (returns null). */
export declare function createCheckoutStarter(start: () => Promise<string>): () => Promise<string | null>;
/** The checkout id from the return page's query (?checkout=co_…), or null if absent or malformed. */
export declare function checkoutIdFromLocation(search: string): string | null;
/** True when the customer came back through the hosted page's "Leave and return" link (&cancelled=1). Display only. */
export declare function wasCancelled(search: string): boolean;
export type ResultStatus = "paid" | "open" | "expired";
export declare const POLL_EVERY_MS = 3000;
export declare const POLL_FOR_MS = 60000;
/** Wait this long before asking again, or stop. Only an open order is asked about again, for up to 60 seconds. */
export declare function nextPoll(status: ResultStatus, elapsedMs: number): "stop" | number;
