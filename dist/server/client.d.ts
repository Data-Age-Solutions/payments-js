/**
 * A small client for the payments API, for your server only (Node 18.17+). The API key never leaves your server:
 * this refuses to run in a browser.
 */
import { type Checkout } from "../shared/types.ts";
export interface PaymentsClientOptions {
    /** The payments service address, for example https://payments.example.com (your PAYMENTS_BASE_URL). */
    baseUrl: string;
    /** Your app's API key (your PAYMENTS_API_KEY). Keep it in a server environment variable. */
    apiKey: string;
    fetch?: typeof fetch;
}
export interface CreateCheckoutInput {
    /** A string with exactly two decimals, more than 0.00, for example "25.00". Work it out on your server. */
    amount: string;
    orderReference: string;
    description: string;
    /** Where the customer comes back to. Its origin must be registered for your app. */
    returnUrl: string;
    /** One per order, for example "create-<order id>". Retrying with the same key returns the same checkout. */
    idempotencyKey: string;
    customerEmail?: string;
    metadata?: Record<string, unknown>;
    expiresInMinutes?: number;
}
export interface PaymentsClient {
    createCheckout(input: CreateCheckoutInput): Promise<Checkout>;
    getCheckout(id: string): Promise<Checkout>;
}
export declare function createPaymentsClient(options: PaymentsClientOptions): PaymentsClient;
