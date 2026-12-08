import { createWebhookRoute } from "@data-age/payments/next";
import { db } from "@/lib/orders";

export const { POST } = createWebhookRoute({
  secret: process.env.PAYMENTS_WEBHOOK_SECRET ?? "",
  onEvent: async (event) => {
    if (event.type === "checkout.paid") await db.markPaid(event.checkout.orderReference, event.id);
    if (event.type === "checkout.expired") await db.nextAttempt(event.checkout.orderReference, event.id);
  },
});
