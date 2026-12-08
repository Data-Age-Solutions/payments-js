/**
 * Browser logic behind PayButton and usePaymentResult, kept free of React so it can be tested. It only ever talks to
 * YOUR site's routes; it never sees an API key or a webhook secret.
 */
import { CHECKOUT_ID_PATTERN } from "../shared/types.js";
/** The checkout URL, only if it is https on exactly the payments origin (scheme, host and port); otherwise null. */
export function safeCheckoutUrl(candidate, paymentsOrigin) {
    if (typeof candidate !== "string")
        return null;
    try {
        const url = new URL(candidate);
        const expected = new URL(paymentsOrigin);
        if (url.protocol !== "https:" || url.origin !== expected.origin)
            return null;
        return url.toString();
    }
    catch {
        return null;
    }
}
/** Asks your checkout route for a checkout and returns the hosted page's URL (checked), or throws a readable error. */
export async function startCheckout(options) {
    const doFetch = options.fetch ?? fetch;
    const res = await doFetch(options.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options.body ?? {}),
    });
    let data = {};
    try {
        data = (await res.json());
    }
    catch {
        // keep the generic message below
    }
    if (!res.ok)
        throw new Error(typeof data.error === "string" ? data.error : "The payment could not be started. Please try again.");
    const url = safeCheckoutUrl(data.checkoutUrl, options.paymentsOrigin);
    if (!url)
        throw new Error("The payment could not be started (unexpected payment address).");
    return url;
}
/** Wraps a start function so a second call while the first is running does nothing (returns null). */
export function createCheckoutStarter(start) {
    let running = false;
    return async () => {
        if (running)
            return null;
        running = true;
        try {
            return await start();
        }
        finally {
            running = false;
        }
    };
}
/** The checkout id from the return page's query (?checkout=co_…), or null if absent or malformed. */
export function checkoutIdFromLocation(search) {
    const id = new URLSearchParams(search).get("checkout");
    return id && CHECKOUT_ID_PATTERN.test(id) ? id : null;
}
/** True when the customer came back through the hosted page's "Leave and return" link (&cancelled=1). Display only. */
export function wasCancelled(search) {
    return new URLSearchParams(search).get("cancelled") === "1";
}
export const POLL_EVERY_MS = 3000;
export const POLL_FOR_MS = 60_000;
/** Wait this long before asking again, or stop. Only an open order is asked about again, for up to 60 seconds. */
export function nextPoll(status, elapsedMs) {
    if (status !== "open")
        return "stop";
    return elapsedMs + POLL_EVERY_MS > POLL_FOR_MS ? "stop" : POLL_EVERY_MS;
}
