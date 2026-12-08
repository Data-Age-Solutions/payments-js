import { createStatusRoute } from "@data-age/payments/next";
import { db } from "@/lib/orders";

export const { GET } = createStatusRoute({
  lookup: async (checkoutId) => {
    const order = await db.byCheckoutId(checkoutId);
    return order ? { status: order.paid ? "paid" : "open", orderReference: order.id } : null;
  },
});
