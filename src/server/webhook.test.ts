import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyWebhook } from "./webhook.ts";
import { WebhookSignatureError } from "./errors.ts";

const SECRET = "test-webhook-secret";
const NOW = 1_765_000_000;
const now = () => NOW;

function sign(body: string, t = NOW, secret = SECRET): string {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
}

const BODY = JSON.stringify({
  id: "evt_dlv_0f3a1c9e5b7d4a220f3a1c9e",
  type: "checkout.paid",
  version: 1,
  createdAt: "2026-12-08T09:30:00.000Z",
  checkout: { id: "co_0123456789abcdef0123456789abcdef", status: "paid", orderReference: "order-1001" },
});

test("a genuine webhook verifies and is parsed", () => {
  const event = verifyWebhook(BODY, sign(BODY), SECRET, { now });
  assert.equal(event.type, "checkout.paid");
  assert.equal(event.checkout.id, "co_0123456789abcdef0123456789abcdef");
});

test("a body with non-ASCII text verifies over the exact raw text", () => {
  const body = JSON.stringify({ id: "evt_1", type: "checkout.paid", version: 1, checkout: { description: "Café crème – ½ price ✓" } });
  assert.equal(verifyWebhook(body, sign(body), SECRET, { now }).checkout.description, "Café crème – ½ price ✓");
});

test("a tampered body, a wrong secret, or a re-serialised body is refused", () => {
  assert.throws(() => verifyWebhook(BODY.replace("paid", "expired"), sign(BODY), SECRET, { now }), WebhookSignatureError);
  assert.throws(() => verifyWebhook(BODY, sign(BODY, NOW, "other-secret"), SECRET, { now }), WebhookSignatureError);
  const reserialised = JSON.stringify(JSON.parse(BODY), null, 2);
  assert.throws(() => verifyWebhook(reserialised, sign(BODY), SECRET, { now }), WebhookSignatureError);
});

test("a timestamp more than 300 seconds old or ahead is refused; within 300 is fine", () => {
  assert.throws(() => verifyWebhook(BODY, sign(BODY, NOW - 301), SECRET, { now }), WebhookSignatureError);
  assert.throws(() => verifyWebhook(BODY, sign(BODY, NOW + 301), SECRET, { now }), WebhookSignatureError);
  assert.equal(verifyWebhook(BODY, sign(BODY, NOW - 300), SECRET, { now }).type, "checkout.paid");
});

test("a missing or malformed signature header is refused before anything is parsed", () => {
  for (const header of [null, "", "t=1", "v1=abc", `t=${NOW},v1=${"A".repeat(64)}`, `t=x,v1=${"a".repeat(64)}`, `${sign(BODY)},extra=1`]) {
    assert.throws(() => verifyWebhook(BODY, header, SECRET, { now }), WebhookSignatureError, String(header));
  }
  assert.throws(() => verifyWebhook("not json", sign("not json"), SECRET, { now }), WebhookSignatureError);
});
