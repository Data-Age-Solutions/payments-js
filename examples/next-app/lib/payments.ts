import { createPaymentsClient } from "@data-age/payments/server";

export const payments = createPaymentsClient({
  baseUrl: process.env.PAYMENTS_BASE_URL ?? "https://payments.example.com",
  apiKey: process.env.PAYMENTS_API_KEY ?? "not-set",
});
