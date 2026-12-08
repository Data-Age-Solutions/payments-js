/**
 * Ready Next.js App Router route handlers (they use only the standard Request and Response, so any framework with
 * those works too). Run them on the Node.js runtime: they use your API key and webhook secret.
 */
import type { CreateCheckoutInput, PaymentsClient } from "../server/client.ts";
import { PaymentsApiError, WebhookSignatureError } from "../server/errors.ts";
import { verifyWebhook } from "../server/webhook.ts";
import { CHECKOUT_ID_PATTERN, type Checkout, type WebhookEvent } from "../shared/types.ts";

const json = (body: unknown, status = 200) => Response.json(body, { status });

/**
 * Throw this from `price` to refuse a checkout with a message the customer may see (for example "That order does not
 * exist."). Any other error is treated as a server fault: logged on your server, never shown to the browser.
 */
export class CheckoutRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CheckoutRefusal";
  }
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
export function createCheckoutRoute<Body = Record<string, unknown>>(options: CheckoutRouteOptions<Body>) {
  return {
    async POST(request: Request): Promise<Response> {
      if (options.authorize && !(await options.authorize(request))) return json({ error: "forbidden" }, 403);
      let body: Body;
      try {
        body = (await request.json()) as Body;
      } catch {
        return json({ error: "The request body must be JSON." }, 400);
      }
      let priced: PricedCheckout;
      try {
        priced = await options.price(body, request);
      } catch (err) {
        // Only a deliberate refusal is shown; anything else may carry internal details (database errors and so on).
        if (err instanceof CheckoutRefusal) return json({ error: err.message }, 400);
        console.error("@data-age/payments: price() failed", err instanceof Error ? err.name : typeof err);
        return json({ error: "The payment could not be started. Please try again." }, 500);
      }
      let checkout: Checkout;
      try {
        checkout = await options.client.createCheckout({ ...priced, returnUrl: options.returnUrl(body, request) });
      } catch (err) {
        if (err instanceof PaymentsApiError) return json({ error: err.code }, 502);
        return json({ error: "payments_unavailable" }, 502);
      }
      if (options.onCreated) {
        try {
          await options.onCreated(checkout, body);
        } catch (err) {
          console.error("@data-age/payments: onCreated() failed", err instanceof Error ? err.name : typeof err);
          return json({ error: "The payment could not be started. Please try again." }, 500);
        }
      }
      return json({ checkoutUrl: checkout.checkoutUrl, checkoutId: checkout.id });
    },
  };
}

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
export function createWebhookRoute(options: WebhookRouteOptions) {
  return {
    async POST(request: Request): Promise<Response> {
      const raw = await request.text();
      let event: WebhookEvent;
      try {
        event = verifyWebhook(raw, request.headers.get("x-payments-signature"), options.secret);
      } catch (err) {
        if (err instanceof WebhookSignatureError) return json({ error: "invalid signature" }, 401);
        throw err;
      }
      try {
        await options.onEvent(event);
      } catch {
        return json({ error: "retry" }, 500);
      }
      return json({ ok: true });
    },
  };
}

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
export function createStatusRoute(options: StatusRouteOptions) {
  return {
    async GET(request: Request): Promise<Response> {
      const id = new URL(request.url).searchParams.get("checkout") ?? "";
      if (!CHECKOUT_ID_PATTERN.test(id)) return json({ error: "bad checkout id" }, 400);
      const found = await options.lookup(id);
      if (!found) return json({ error: "not found" }, 404);
      return json({ status: found.status, orderReference: found.orderReference });
    },
  };
}
