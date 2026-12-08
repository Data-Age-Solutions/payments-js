import { PayButton } from "@data-age/payments/react";

export default function Shop() {
  return (
    <main>
      <h1>Order 1001</h1>
      <p>Annual plan: USD 25.00</p>
      <PayButton endpoint="/api/payments/checkout" body={{ orderId: "1001" }} paymentsOrigin={process.env.NEXT_PUBLIC_PAYMENTS_ORIGIN ?? ""}>
        Pay USD 25.00
      </PayButton>
    </main>
  );
}
