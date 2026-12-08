import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { CheckoutRefusal, createCheckoutRoute, createStatusRoute, createWebhookRoute } from "./routes.ts";
import { PaymentsApiError } from "../server/errors.ts";
import type { PaymentsClient } from "../server/client.ts";
import type { Checkout, WebhookEvent } from "../shared/types.ts";

const ID = "co_0123456789abcdef0123456789abcdef";
const CHECKOUT = { id: ID, checkoutUrl: `https://pay.example.test/checkout/${ID}` } as Checkout;

function fakeClient(result: Checkout | Error = CHECKOUT) {
  const created: unknown[] = [];
  const client: PaymentsClient = {
    async createCheckout(input) {
      created.push(input);
      if (result instanceof Error) throw result;
      return result;
    },
    async getCheckout() {
      throw new Error("the routes never read the API");
    },
  };
  return { client, created };
}

const post = (body: unknown, url = "https://shop.example/api/payments/checkout") =>
  new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const price = async (body: { orderId?: string }) => ({
  amount: "25.00",
  orderReference: `order-${body.orderId}`,
  description: "Order",
  idempotencyKey: `create-${body.orderId}`,
});

// --- checkout route ---------------------------------------------------------------------------------

test("checkout route: prices on the server and answers the checkout URL and id; an amount in the body is ignored", async () => {
  const { client, created } = fakeClient();
  const { POST } = createCheckoutRoute({ client, price, returnUrl: () => "https://shop.example/payment/return" });
  const res = await POST(post({ orderId: "1001", amount: "0.01" }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { checkoutUrl: CHECKOUT.checkoutUrl, checkoutId: ID });
  assert.deepEqual(created, [{
    amount: "25.00", orderReference: "order-1001", description: "Order", idempotencyKey: "create-1001",
    returnUrl: "https://shop.example/payment/return",
  }]);
});

test("checkout route: authorize refusing answers 403 before pricing or creating anything", async () => {
  const { client, created } = fakeClient();
  let priced = 0;
  const { POST } = createCheckoutRoute({
    client,
    price: async (b) => (priced++, price(b)),
    returnUrl: () => "https://shop.example/r",
    authorize: async () => false,
  });
  const res = await POST(post({ orderId: "1" }));
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: "forbidden" });
  assert.equal(priced, 0);
  assert.equal(created.length, 0);
});

test("checkout route: a price that throws answers 400 with its message; an API error answers 502 with the API code", async () => {
  const bad = createCheckoutRoute({
    client: fakeClient().client,
    price: async () => {
      throw new CheckoutRefusal("That order does not exist.");
    },
    returnUrl: () => "https://shop.example/r",
  });
  const r1 = await bad.POST(post({ orderId: "x" }));
  assert.equal(r1.status, 400);
  assert.deepEqual(await r1.json(), { error: "That order does not exist." });

  const api = createCheckoutRoute({
    client: fakeClient(new PaymentsApiError(422, "return_url_not_allowed", "not registered")).client,
    price,
    returnUrl: () => "https://shop.example/r",
  });
  const r2 = await api.POST(post({ orderId: "1" }));
  assert.equal(r2.status, 502);
  assert.deepEqual(await r2.json(), { error: "The payment could not be started. Please try again.", code: "return_url_not_allowed" });
});

test("checkout route: a body that is not JSON answers 400", async () => {
  const { POST } = createCheckoutRoute({ client: fakeClient().client, price, returnUrl: () => "https://shop.example/r" });
  const res = await POST(new Request("https://shop.example/api", { method: "POST", body: "not json" }));
  assert.equal(res.status, 400);
});

// --- webhook route ----------------------------------------------------------------------------------

const SECRET = "test-webhook-secret";
const EVENT_BODY = JSON.stringify({ id: "evt_1", type: "checkout.paid", version: 1, createdAt: "", checkout: { id: ID } });
function signed(body: string, secret = SECRET) {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return new Request("https://shop.example/api/payments/webhook", { method: "POST", headers: { "x-payments-signature": `t=${t},v1=${v1}` }, body });
}

test("webhook route: a genuine event is passed to onEvent and answered 200", async () => {
  const seen: WebhookEvent[] = [];
  const { POST } = createWebhookRoute({ secret: SECRET, onEvent: async (e) => void seen.push(e) });
  const res = await POST(signed(EVENT_BODY));
  assert.equal(res.status, 200);
  assert.equal(seen[0].id, "evt_1");
});

test("webhook route: a bad signature answers 401 and never calls onEvent", async () => {
  let called = 0;
  const { POST } = createWebhookRoute({ secret: SECRET, onEvent: async () => void called++ });
  assert.equal((await POST(signed(EVENT_BODY, "wrong-secret"))).status, 401);
  assert.equal((await POST(new Request("https://shop.example/w", { method: "POST", body: EVENT_BODY }))).status, 401);
  assert.equal(called, 0);
});

test("webhook route: onEvent throwing answers 500 so the platform retries", async () => {
  const { POST } = createWebhookRoute({
    secret: SECRET,
    onEvent: async () => {
      throw new Error("db down");
    },
  });
  assert.equal((await POST(signed(EVENT_BODY))).status, 500);
});

// --- status route -----------------------------------------------------------------------------------

test("status route: answers the site's own record and never calls the payments API", async () => {
  const asked: string[] = [];
  const { GET } = createStatusRoute({ lookup: async (id) => (asked.push(id), { status: "paid", orderReference: "order-1001" }) });
  const res = await GET(new Request(`https://shop.example/api/payments/status?checkout=${ID}`));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: "paid", orderReference: "order-1001" });
  assert.deepEqual(asked, [ID]);
});

test("status route: a missing or malformed id answers 400 without a lookup; an unknown one 404", async () => {
  let looked = 0;
  const { GET } = createStatusRoute({ lookup: async () => (looked++, null) });
  for (const q of ["", "?checkout=", "?checkout=co_123", "?checkout=../../x"]) {
    assert.equal((await GET(new Request(`https://shop.example/s${q}`))).status, 400, q);
  }
  assert.equal(looked, 0);
  assert.equal((await GET(new Request(`https://shop.example/s?checkout=${ID}`))).status, 404);
});

test("checkout route: any other error from price answers a generic 500 and never shows its message", async () => {
  const quiet = console.error;
  console.error = () => undefined;
  try {
    const { POST } = createCheckoutRoute({
      client: fakeClient().client,
      price: async () => {
        throw new Error("connect ECONNREFUSED db.internal:5432 password=hunter2");
      },
      returnUrl: () => "https://shop.example/r",
    });
    const res = await POST(post({ orderId: "1" }));
    assert.equal(res.status, 500);
    const text = await res.text();
    assert.doesNotMatch(text, /ECONNREFUSED|hunter2|db.internal/);
  } finally {
    console.error = quiet;
  }
});

test("checkout route: onCreated receives the new checkout and the body, before the answer, to store the checkout id", async () => {
  const stored: Array<[string, unknown]> = [];
  const { POST } = createCheckoutRoute<{ orderId: string }>({
    client: fakeClient().client,
    price,
    returnUrl: () => "https://shop.example/r",
    onCreated: async (checkout, body) => void stored.push([checkout.id, body.orderId]),
  });
  assert.equal((await POST(post({ orderId: "1001" }))).status, 200);
  assert.deepEqual(stored, [[ID, "1001"]]);
});

// --- Final review fixes -------------------------------------------------------------------------------

test("checkout route: a replayed checkout that is expired or paid is not sent to the customer", async () => {
  for (const [status, error] of [["expired", "checkout_expired"], ["paid", "already_paid"]] as const) {
    const { POST } = createCheckoutRoute({ client: fakeClient({ ...CHECKOUT, status } as Checkout).client, price, returnUrl: () => "https://shop.example/r" });
    const res = await POST(post({ orderId: "1" }));
    assert.equal(res.status, 409, status);
    const body = await res.json();
    assert.equal(body.code, error);
    assert.equal(typeof body.error, "string");
    assert.doesNotMatch(body.error, /_/); // a sentence for people, not a code
  }
});

test("checkout route: an API error gives the customer a sentence and keeps the code separate", async () => {
  const { POST } = createCheckoutRoute({
    client: fakeClient(new PaymentsApiError(409, "idempotency_conflict", "different body")).client,
    price,
    returnUrl: () => "https://shop.example/r",
  });
  const body = await (await POST(post({ orderId: "1" }))).json();
  assert.equal(body.code, "idempotency_conflict");
  assert.equal(body.error, "The payment could not be started. Please try again.");
});
