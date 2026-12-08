/** The payments API refused a request. Switch on `code` (stable); `message` is for people. */
export class PaymentsApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "PaymentsApiError";
    this.status = status;
    this.code = code;
  }
}

/** A webhook did not prove it came from the payments platform. Answer 401 and do nothing with it. */
export class WebhookSignatureError extends Error {
  constructor(message = "Invalid webhook signature") {
    super(message);
    this.name = "WebhookSignatureError";
  }
}
