import { CheckoutRefusal, createCheckoutRoute } from "@data-age/payments/next";
import { db } from "@/lib/orders";
import { payments } from "@/lib/payments";

export const { POST } = createCheckoutRoute<{ orderId: string }>({
  client: payments,
  price: async ({ orderId }) => {
    const order = await db.get(String(orderId));
    if (!order) throw new CheckoutRefusal("That order does not exist.");
    if (order.paid) throw new CheckoutRefusal("That order is already paid.");
    return { amount: order.total, orderReference: order.id, description: `Order ${order.id}`, idempotencyKey: `create-${order.id}-${order.attempt}` };
  },
  returnUrl: () => `${process.env.SITE_URL}/payment/return`,
  onCreated: async (checkout, { orderId }) => db.setCheckoutId(String(orderId), checkout.id),
});
