import { PaymentsApiError, WebhookSignatureError } from "../server/errors.js";
import { verifyWebhook } from "../server/webhook.js";
import { CHECKOUT_ID_PATTERN } from "../shared/types.js";
const json = (body, status = 200) => Response.json(body, { status });
const CANNOT_START = "The payment could not be started. Please try again.";
/**
 * Throw this from `price` to refuse a checkout with a message the customer may see (for example "That order does not
 * exist."). Any other error is treated as a server fault: logged on your server, never shown to the browser.
 */
export class CheckoutRefusal extends Error {
    constructor(message) {
        super(message);
        this.name = "CheckoutRefusal";
    }
}
/** POST: { ...your body } → { checkoutUrl, checkoutId }. */
export function createCheckoutRoute(options) {
    return {
        async POST(request) {
            if (options.authorize && !(await options.authorize(request)))
                return json({ error: "forbidden" }, 403);
            let body;
            try {
                body = (await request.json());
            }
            catch {
                return json({ error: "The request body must be JSON." }, 400);
            }
            let priced;
            try {
                priced = await options.price(body, request);
            }
            catch (err) {
                // Only a deliberate refusal is shown; anything else may carry internal details (database errors and so on).
                if (err instanceof CheckoutRefusal)
                    return json({ error: err.message }, 400);
                console.error("@data-age/payments: price() failed", err instanceof Error ? err.name : typeof err);
                return json({ error: CANNOT_START }, 500);
            }
            let checkout;
            try {
                checkout = await options.client.createCheckout({ ...priced, returnUrl: options.returnUrl(body, request) });
            }
            catch (err) {
                // A sentence for the customer; the API's code stays separate (log or switch on it, never show it).
                const code = err instanceof PaymentsApiError ? err.code : "payments_unavailable";
                console.error("@data-age/payments: createCheckout failed", code);
                return json({ error: CANNOT_START, code }, 502);
            }
            // The same idempotency key returns the same checkout, even after it expired or was paid: never send the
            // customer to one that can no longer be paid. Use a new key per attempt (see the README).
            if (checkout.status === "expired")
                return json({ error: "This payment link has expired. Please try again.", code: "checkout_expired" }, 409);
            if (checkout.status === "paid")
                return json({ error: "This order is already paid.", code: "already_paid" }, 409);
            if (options.onCreated) {
                try {
                    await options.onCreated(checkout, body);
                }
                catch (err) {
                    console.error("@data-age/payments: onCreated() failed", err instanceof Error ? err.name : typeof err);
                    return json({ error: CANNOT_START }, 500);
                }
            }
            return json({ checkoutUrl: checkout.checkoutUrl, checkoutId: checkout.id });
        },
    };
}
/** POST: verifies the raw body, then calls onEvent. 401 on a bad signature, 500 if onEvent throws, else 200. */
export function createWebhookRoute(options) {
    return {
        async POST(request) {
            const raw = await request.text();
            let event;
            try {
                event = verifyWebhook(raw, request.headers.get("x-payments-signature"), options.secret);
            }
            catch (err) {
                if (err instanceof WebhookSignatureError)
                    return json({ error: "invalid signature" }, 401);
                throw err;
            }
            try {
                await options.onEvent(event);
            }
            catch {
                return json({ error: "retry" }, 500);
            }
            return json({ ok: true });
        },
    };
}
/**
 * GET ?checkout=co_… → { status, orderReference } from YOUR record. The return page asks this; it never calls the
 * payments API, so visitors cannot use up your API limits, and the page never says paid before your order is.
 */
export function createStatusRoute(options) {
    return {
        async GET(request) {
            const id = new URL(request.url).searchParams.get("checkout") ?? "";
            if (!CHECKOUT_ID_PATTERN.test(id))
                return json({ error: "bad checkout id" }, 400);
            const found = await options.lookup(id);
            if (!found)
                return json({ error: "not found" }, 404);
            return json({ status: found.status, orderReference: found.orderReference });
        },
    };
}
