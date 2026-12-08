"use client";
import { usePaymentResult } from "@data-age/payments/react";

export default function PaymentReturn() {
  const { status, orderReference } = usePaymentResult({ endpoint: "/api/payments/status" });
  if (status === "paid") return <p>Thank you, payment for order {orderReference} was received.</p>;
  if (status === "loading" || status === "open") return <p>Confirming your payment…</p>;
  if (status === "cancelled") return <p>You left the payment page, so nothing has been paid. You can try again from your order.</p>;
  if (status === "timeout") return <p>Still confirming. We will email you as soon as it is through.</p>;
  return <p>This payment was not completed. You can try again from your order.</p>;
}
