# @data-age/payments

Take payments on React and Next.js sites through the Data Age payments platform. Customers pay on the platform's
**hosted checkout page** (EcoCash, OneMoney, InnBucks, O'mari, cards, PayPal and more, depending on your
organisation's settings) and come back to your site. Your server keeps the API key; the browser never sees it.

```
Your page ── PayButton ──► your /api/payments/checkout ──► payments platform ──► hosted checkout
                                                                       │
Your order ◄── your /api/payments/webhook ◄── signed webhook (the truth)┘
Return page ── usePaymentResult ──► your /api/payments/status (your own record)
```

## Install

```bash
npm i github:Data-Age-Solutions/payments-js#v0.1.1
```

Pin an exact version tag. Release tags are protected and never move. Node 18.17 or newer; React 18 or 19.

## What you need from the payments team

Ask for an **app** for your site. You give them your site's address (the **return origin**, for example
`https://shop.example`) and your **webhook URL** (`https://shop.example/api/payments/webhook`). You get, once:

- `PAYMENTS_BASE_URL`: the payments service address
- `PAYMENTS_API_KEY`: your API key (server only, never in the browser or git)
- `PAYMENTS_WEBHOOK_SECRET`: your webhook secret (server only)

## Next.js in 10 minutes (App Router)

**1. Environment** (`.env.local`, and the same names in your host's settings):

```bash
PAYMENTS_BASE_URL=https://payments.example.com
PAYMENTS_API_KEY=...
PAYMENTS_WEBHOOK_SECRET=...
SITE_URL=https://shop.example
NEXT_PUBLIC_PAYMENTS_ORIGIN=https://payments.example.com
```

**2. A client** (`lib/payments.ts`):

```ts
import { createPaymentsClient } from "@data-age/payments/server";

export const payments = createPaymentsClient({
  baseUrl: process.env.PAYMENTS_BASE_URL!,
  apiKey: process.env.PAYMENTS_API_KEY!,
});
```

**3. Three routes:**

```ts
// app/api/payments/checkout/route.ts
import { CheckoutRefusal, createCheckoutRoute } from "@data-age/payments/next";
import { payments } from "@/lib/payments";

export const { POST } = createCheckoutRoute<{ orderId: string }>({
  client: payments,
  // Price from YOUR data. Never take an amount from the browser.
  price: async ({ orderId }) => {
    const order = await db.orders.get(orderId);
    if (!order) throw new CheckoutRefusal("That order does not exist.");
    // One key per attempt: the same key always returns the same checkout, even after it expired.
    return { amount: order.total, orderReference: order.id, description: `Order ${order.id}`, idempotencyKey: `create-${order.id}-${order.attempt}` };
  },
  returnUrl: () => `${process.env.SITE_URL}/payment/return`,
  // Keep the checkout id on your order: the status route and reconciliation look orders up by it.
  onCreated: async (checkout, { orderId }) => db.orders.setCheckoutId(orderId, checkout.id),
  // Optional: who may start a checkout (sign-in check, your own rate limit). The route is public.
  // authorize: async (request) => true,
});
```

```ts
// app/api/payments/webhook/route.ts
import { createWebhookRoute } from "@data-age/payments/next";

export const { POST } = createWebhookRoute({
  secret: process.env.PAYMENTS_WEBHOOK_SECRET!,
  onEvent: async (event) => {
    // Events can repeat and arrive out of order: ignore an event.id you have seen, treat paid as final,
    // and ignore checkout.expired once the order is paid.
    if (event.type === "checkout.paid") await db.orders.markPaid(event.checkout.orderReference, event.id);
    // An expired checkout can't be paid: the next click needs a new key (a new attempt).
    if (event.type === "checkout.expired") await db.orders.nextAttempt(event.checkout.orderReference, event.id);
  },
});
```

If a click comes before that webhook, the checkout route answers `409` (`checkout_expired`) and `PayButton` shows
"This payment link has expired. Please try again."; it never sends the customer to a checkout that can't be paid.

```ts
// app/api/payments/status/route.ts   (the return page asks this; it reads YOUR record, never the API)
import { createStatusRoute } from "@data-age/payments/next";

export const { GET } = createStatusRoute({
  lookup: async (checkoutId) => {
    const order = await db.orders.byCheckoutId(checkoutId);
    return order ? { status: order.paid ? "paid" : "open", orderReference: order.id } : null;
  },
});
```

**4. The button and the return page:**

```tsx
import { PayButton } from "@data-age/payments/react";

<PayButton endpoint="/api/payments/checkout" body={{ orderId: "1001" }} paymentsOrigin={process.env.NEXT_PUBLIC_PAYMENTS_ORIGIN!}>
  Pay now
</PayButton>
```

```tsx
// app/payment/return/page.tsx
"use client";
import { usePaymentResult } from "@data-age/payments/react";

export default function Return() {
  const { status } = usePaymentResult({ endpoint: "/api/payments/status" });
  if (status === "paid") return <p>Thank you, your payment was received.</p>;
  if (status === "open" || status === "loading") return <p>Confirming your payment…</p>;
  if (status === "cancelled") return <p>You left the payment page, so nothing has been paid. You can try again from your order.</p>;
  if (status === "timeout") return <p>Still confirming. We will email you as soon as it is through.</p>;
  return <p>This payment was not completed. You can try again from your order.</p>;
}
```

A complete example is in [`examples/next-app`](examples/next-app).

## Rules that keep you safe

- **The price is decided on your server**, in `price`. The browser only says which order.
- **Only the webhook (or your own server reading the checkout) marks an order paid.** Never the return page or the URL.
- **The webhook is verified on the raw body** (the route does it). Reply quickly; heavy work after.
- **Events repeat and can be out of order.** Make `onEvent` idempotent by `event.id`; `paid` is final.
- **Reconcile from your server**, not from visitors: for an order still open after a while, call
  `payments.getCheckout(id)` from a scheduled job. The API allows 120 reads a minute per app.
- **Local testing:** webhooks need a public `https` address on port 443 (use a tunnel).

## Without Next.js

`@data-age/payments/server` works in any Node server: `createPaymentsClient(...).createCheckout(...)`,
`.getCheckout(id)` and `verifyWebhook(rawBody, signatureHeader, secret)`. The routes in `/next` use only the standard
`Request` and `Response`, so they also work in other frameworks that use them.

## Licence

MIT. This package only calls the payments API; it is of no use without an app issued by the platform.
