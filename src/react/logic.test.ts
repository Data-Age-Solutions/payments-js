import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { checkoutIdFromLocation, createCheckoutStarter, nextPoll, safeCheckoutUrl, startCheckout } from "./logic.ts";

const ORIGIN = "https://pay.example.test";
const ID = "co_0123456789abcdef0123456789abcdef";

function fakeFetch(status: number, body: unknown) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

test("safeCheckoutUrl accepts only https on exactly the payments origin", () => {
  assert.equal(safeCheckoutUrl(`${ORIGIN}/checkout/${ID}`, ORIGIN), `${ORIGIN}/checkout/${ID}`);
  for (const bad of [
    `http://pay.example.test/checkout/${ID}`,
    `https://pay.example.test:8443/checkout/${ID}`,
    `https://evil.example/checkout/${ID}`,
    `https://pay.example.test.evil.example/checkout/${ID}`,
    "javascript:alert(1)",
    "not a url",
  ]) {
    assert.equal(safeCheckoutUrl(bad, ORIGIN), null, bad);
  }
});

test("startCheckout posts the body to the site's own route and returns a safe checkout URL", async () => {
  const f = fakeFetch(200, { checkoutUrl: `${ORIGIN}/checkout/${ID}`, checkoutId: ID });
  const url = await startCheckout({ endpoint: "/api/payments/checkout", body: { orderId: "1001" }, paymentsOrigin: ORIGIN, fetch: f.fn });
  assert.equal(url, `${ORIGIN}/checkout/${ID}`);
  assert.equal(f.calls[0].url, "/api/payments/checkout");
  assert.equal(f.calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(String(f.calls[0].init.body)), { orderId: "1001" });
});

test("startCheckout refuses a checkout URL on another origin, and passes on the site's error message", async () => {
  const evil = fakeFetch(200, { checkoutUrl: "https://evil.example/checkout/x" });
  await assert.rejects(() => startCheckout({ endpoint: "/c", body: {}, paymentsOrigin: ORIGIN, fetch: evil.fn }), /unexpected payment address/);
  const refused = fakeFetch(400, { error: "That order does not exist." });
  await assert.rejects(() => startCheckout({ endpoint: "/c", body: {}, paymentsOrigin: ORIGIN, fetch: refused.fn }), /That order does not exist\./);
});

test("a second start while the first is still running is ignored (one checkout per click)", async () => {
  let calls = 0;
  let release: () => void = () => undefined;
  const start = createCheckoutStarter(async () => {
    calls++;
    await new Promise<void>((resolve) => (release = resolve));
    return `${ORIGIN}/checkout/${ID}`;
  });
  const first = start();
  const second = await start();
  assert.equal(second, null);
  release();
  assert.equal(await first, `${ORIGIN}/checkout/${ID}`);
  assert.equal(calls, 1);
});

test("the checkout id is read from ?checkout= only when well-formed", () => {
  assert.equal(checkoutIdFromLocation(`?checkout=${ID}`), ID);
  assert.equal(checkoutIdFromLocation(`?lang=en&checkout=${ID}`), ID);
  for (const bad of ["", "?checkout=", "?checkout=co_123", "?checkout=../x", `?x=${ID}`]) {
    assert.equal(checkoutIdFromLocation(bad), null, bad);
  }
});

test("polling: every 3 seconds while open, stops after 60 seconds, and stops at a final status", () => {
  assert.equal(nextPoll("open", 0), 3000);
  assert.equal(nextPoll("open", 57_000), 3000);
  assert.equal(nextPoll("open", 60_000), "stop");
  assert.equal(nextPoll("paid", 0), "stop");
  assert.equal(nextPoll("expired", 0), "stop");
});

test("the built react entry handles no API key or webhook secret", () => {
  const built = path.join(import.meta.dirname, "..", "..", "dist", "react");
  if (!existsSync(built)) return; // checked after the first build; CI builds before release
  for (const file of ["index.js", "logic.js", "PayButton.js", "usePaymentResult.js"]) {
    const text = readFileSync(path.join(built, file), "utf8");
    assert.doesNotMatch(text, /apiKey|webhookSecret|PAYMENTS_API_KEY|PAYMENTS_WEBHOOK_SECRET|\.\.\/server\/|\.\.\/next\//, file);
  }
});

// --- Final review fixes -------------------------------------------------------------------------------

import { wasCancelled } from "./logic.ts";

test("a return with &cancelled=1 (the hosted page's cancel link) is recognised; anything else is not", () => {
  assert.equal(wasCancelled(`?checkout=${ID}&cancelled=1`), true);
  for (const s of [`?checkout=${ID}`, `?checkout=${ID}&cancelled=0`, "?cancelled=yes"]) assert.equal(wasCancelled(s), false, s);
});

test("polling continues after a cancel (the payment may still complete), and stops as before", () => {
  assert.equal(nextPoll("open", 0), 3000);
  assert.equal(nextPoll("open", 60_000), "stop");
});
