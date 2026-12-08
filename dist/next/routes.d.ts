/**
 * Ready Next.js App Router route handlers (they use only the standard Request and Response, so any framework with
 * those works too). Run them on the Node.js runtime: they use your API key and webhook secret.
 */
import type { CreateCheckoutInput, PaymentsClient } from "../server/client.ts";
import { type Checkout, type WebhookEvent } from "../shared/types.ts";
/**
 * Throw this from `price` to refuse a checkout with a message the customer may see (for example "That order does not
 * exist."). Any other error is treated as a server fault: logged on your server, never shown to the browser.
 */
export declare class CheckoutRefusal extends Error {
    constructor(message: string);
}
/** What `price` returns: everything to create the checkout except the return URL. The amount comes from YOUR data. */
export type PricedCheckout = Omit<CreateCheckoutInput, "returnUrl">;
export interface CheckoutRouteOptions<Body = Record<string, unknown>> {
    client: PaymentsClient;
    /** Work out the order from your own data. Never take an amount from the request. Throw CheckoutRefusal to refuse with a message (400). */
    price: (body: Body, request: Request) => Promise<PricedCheckout>;
    /** Where the customer comes back to (its origin must be registered for your app). */
    returnUrl: (body: Body, request: Request) => string;
    /** Optional: who may start a checkout (sign-in, your own rate limit). The route is public; falsy answers 403. */
    authorize?: (request: Request) => boolean | Promise<boolean>;
    /**
     * Optional: store the checkout id on your order (the status route and reconciliation look orders up by it). Runs
     * before the answer. A retry with the same idempotency key returns the same checkout, so make this idempotent.
     */
    onCreated?: (checkout: Checkout, body: Body) => Promise<void>;
}
/** POST: { ...your body } → { checkoutUrl, checkoutId }. */
export declare function createCheckoutRoute<Body = Record<string, unknown>>(options: CheckoutRouteOptions<Body>): {
    POST(request: Request): Promise<Response>;
};
export interface WebhookRouteOptions {
    /** Your webhook secret (PAYMENTS_WEBHOOK_SECRET). */
    secret: string;
    /**
     * Record the event (for example mark the order paid). Events can repeat and arrive out of order: make this
     * idempotent by event.id, treat paid as final, and ignore an expired that arrives after paid. Throw to have the
     * platform retry later.
     */
    onEvent: (event: WebhookEvent) => Promise<void>;
}
/** POST: verifies the raw body, then calls onEvent. 401 on a bad signature, 500 if onEvent throws, else 200. */
export declare function createWebhookRoute(options: WebhookRouteOptions): {
    POST(request: Request): Promise<Response>;
};
export interface OrderStatus {
    status: "paid" | "open" | "expired";
    orderReference: string;
}
export interface StatusRouteOptions {
    /** Your own record of the order for this checkout id (set by the webhook). Null if you have none. */
    lookup: (checkoutId: string) => Promise<OrderStatus | null>;
}
/**
 * GET ?checkout=co_… → { status, orderReference } from YOUR record. The return page asks this; it never calls the
 * payments API, so visitors cannot use up your API limits, and the page never says paid before your order is.
 */
export declare function createStatusRoute(options: StatusRouteOptions): {
    GET(request: Request): Promise<Response>;
};
