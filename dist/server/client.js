/**
 * A small client for the payments API, for your server only (Node 18.17+). The API key never leaves your server:
 * this refuses to run in a browser.
 */
import { CHECKOUT_ID_PATTERN } from "../shared/types.js";
import { PaymentsApiError } from "./errors.js";
const AMOUNT = /^(0|[1-9]\d*)\.\d{2}$/;
async function readError(res) {
    let code = "http_error";
    let message = `The payments API answered ${res.status}.`;
    try {
        const body = (await res.json());
        if (typeof body?.error?.code === "string")
            code = body.error.code;
        if (typeof body?.error?.message === "string")
            message = body.error.message;
    }
    catch {
        // Not JSON: keep the generic message.
    }
    return new PaymentsApiError(res.status, code, message);
}
export function createPaymentsClient(options) {
    if (typeof globalThis.window !== "undefined") {
        throw new Error("@data-age/payments/server must not run in a browser");
    }
    if (!options.baseUrl || !options.apiKey)
        throw new Error("createPaymentsClient needs baseUrl and apiKey.");
    const base = options.baseUrl.replace(/\/+$/, "");
    const doFetch = options.fetch ?? fetch;
    const auth = { Authorization: `Bearer ${options.apiKey}`, Accept: "application/json" };
    return {
        async createCheckout(input) {
            if (typeof input.amount !== "string" || !AMOUNT.test(input.amount) || input.amount === "0.00") {
                throw new Error('amount must be a string with exactly two decimals, more than 0.00, like "25.00".');
            }
            if (typeof input.idempotencyKey !== "string" || input.idempotencyKey === "") {
                throw new Error("idempotencyKey is required (one per order, for example create-<order id>).");
            }
            const { idempotencyKey, ...fields } = input;
            const res = await doFetch(`${base}/api/v1/checkouts`, {
                method: "POST",
                headers: { ...auth, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
                body: JSON.stringify({ ...fields, currency: "USD" }),
            });
            if (res.status !== 200 && res.status !== 201)
                throw await readError(res);
            return (await res.json());
        },
        async getCheckout(id) {
            if (typeof id !== "string" || !CHECKOUT_ID_PATTERN.test(id))
                throw new Error("That is not a checkout id.");
            const res = await doFetch(`${base}/api/v1/checkouts/${id}`, { method: "GET", headers: auth });
            if (!res.ok)
                throw await readError(res);
            return (await res.json());
        },
    };
}
