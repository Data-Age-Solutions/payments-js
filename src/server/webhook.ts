/**
 * Webhook verification, exactly as the integration guide describes: header `t=<unix seconds>,v1=<64 hex>`,
 * HMAC-SHA256 with your webhook secret over `<t>.<raw body>`, at most 300 seconds apart either way, compared in
 * constant time. Pass the RAW body text (request.text()), never re-serialised JSON.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { WebhookEvent } from "../shared/types.ts";
import { WebhookSignatureError } from "./errors.ts";

const HEADER = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/;

export function verifyWebhook(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string,
  options: { toleranceSeconds?: number; now?: () => number } = {},
): WebhookEvent {
  if (!secret) throw new Error("verifyWebhook needs your webhook secret.");
  const m = typeof signatureHeader === "string" ? HEADER.exec(signatureHeader) : null;
  if (!m) throw new WebhookSignatureError();
  const t = Number(m[1]);
  const nowSeconds = options.now ? options.now() : Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - t) > (options.toleranceSeconds ?? 300)) throw new WebhookSignatureError("Webhook timestamp is too old or in the future");
  const expected = createHmac("sha256", secret).update(`${m[1]}.${rawBody}`, "utf8").digest();
  const given = Buffer.from(m[2], "hex");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new WebhookSignatureError();
  try {
    return JSON.parse(rawBody) as WebhookEvent;
  } catch {
    throw new WebhookSignatureError("Webhook body is not valid JSON");
  }
}
