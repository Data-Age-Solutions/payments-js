import { test } from "node:test";
import assert from "node:assert/strict";
import { createPaymentsClient } from "./client.ts";
import { PaymentsApiError } from "./errors.ts";

const CHECKOUT = {
  id: "co_0123456789abcdef0123456789abcdef",
  status: "open",
  checkoutUrl: "https://pay.example.test/checkout/co_0123456789abcdef0123456789abcdef",
  amount: "25.00",
  currency: "USD",
  orderReference: "order-1001",
  description: "Order 1001",
  paidAt: null,
  method: null,
  expiresAt: "2026-12-08T10:00:00.000Z",
  metadata: null,
};

function fakeFetch(status: number, body: unknown) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const input = {
  amount: "25.00",
  orderReference: "order-1001",
  description: "Order 1001",
  returnUrl: "https://shop.example/payment/return",
  idempotencyKey: "create-order-1001",
};

test("createCheckout posts to /api/v1/checkouts with the key, the idempotency key and currency USD", async () => {
  const f = fakeFetch(201, CHECKOUT);
  const client = createPaymentsClient({ baseUrl: "https://pay.example.test/", apiKey: "test-key", fetch: f.fn });
  const checkout = await client.createCheckout({ ...input, metadata: { cart: "c1" } });
  assert.deepEqual(checkout, CHECKOUT);
  assert.equal(f.calls[0].url, "https://pay.example.test/api/v1/checkouts");
  assert.equal(f.calls[0].init.method, "POST");
  const headers = new Headers(f.calls[0].init.headers);
  assert.equal(headers.get("authorization"), "Bearer test-key");
  assert.equal(headers.get("idempotency-key"), "create-order-1001");
  assert.equal(headers.get("content-type"), "application/json");
  assert.deepEqual(JSON.parse(String(f.calls[0].init.body)), {
    amount: "25.00", currency: "USD", orderReference: "order-1001", description: "Order 1001",
    returnUrl: "https://shop.example/payment/return", metadata: { cart: "c1" },
  });
});

test("createCheckout sends the customer's name and email when given", async () => {
  const f = fakeFetch(201, CHECKOUT);
  const client = createPaymentsClient({ baseUrl: "https://pay.example.test", apiKey: "test-key", fetch: f.fn });
  await client.createCheckout({ ...input, customerName: "Jane Moyo", customerEmail: "jane@example.com" });
  const body = JSON.parse(String(f.calls[0].init.body));
  assert.equal(body.customerName, "Jane Moyo");
  assert.equal(body.customerEmail, "jane@example.com");
});

test("an amount that is not a two-decimal string is refused before anything is sent", async () => {
  const f = fakeFetch(201, CHECKOUT);
  const client = createPaymentsClient({ baseUrl: "https://pay.example.test", apiKey: "k", fetch: f.fn });
  for (const amount of ["25", 25, "25.5", "-1.00", "0.00", "05.00"]) {
    await assert.rejects(() => client.createCheckout({ ...input, amount: amount as string }), /amount/i, String(amount));
  }
  await assert.rejects(() => client.createCheckout({ ...input, idempotencyKey: "" }), /idempotencyKey/);
  assert.equal(f.calls.length, 0);
});

test("an API error becomes PaymentsApiError with the status and the API's code", async () => {
  const f = fakeFetch(422, { error: { code: "return_url_not_allowed", message: "Return URL origin is not registered" } });
  const client = createPaymentsClient({ baseUrl: "https://pay.example.test", apiKey: "k", fetch: f.fn });
  await assert.rejects(
    () => client.createCheckout(input),
    (e) => e instanceof PaymentsApiError && e.status === 422 && e.code === "return_url_not_allowed",
  );
});

test("getCheckout reads one checkout with the key", async () => {
  const f = fakeFetch(200, CHECKOUT);
  const client = createPaymentsClient({ baseUrl: "https://pay.example.test", apiKey: "k", fetch: f.fn });
  assert.equal((await client.getCheckout(CHECKOUT.id)).id, CHECKOUT.id);
  assert.equal(f.calls[0].url, `https://pay.example.test/api/v1/checkouts/${CHECKOUT.id}`);
  assert.equal(new Headers(f.calls[0].init.headers).get("authorization"), "Bearer k");
  await assert.rejects(() => client.getCheckout("../../admin"), /checkout id/);
});

test("the server client refuses to run in a browser, so a key is never used there", () => {
  const g = globalThis as { window?: unknown };
  g.window = {};
  try {
    assert.throws(() => createPaymentsClient({ baseUrl: "https://pay.example.test", apiKey: "k" }), {
      message: "@data-age/payments/server must not run in a browser",
    });
  } finally {
    delete g.window;
  }
});
