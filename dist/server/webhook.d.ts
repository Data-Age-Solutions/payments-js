import type { WebhookEvent } from "../shared/types.ts";
export declare function verifyWebhook(rawBody: string, signatureHeader: string | null | undefined, secret: string, options?: {
    toleranceSeconds?: number;
    now?: () => number;
}): WebhookEvent;
