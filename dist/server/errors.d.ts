/** The payments API refused a request. Switch on `code` (stable); `message` is for people. */
export declare class PaymentsApiError extends Error {
    readonly status: number;
    readonly code: string;
    constructor(status: number, code: string, message: string);
}
/** A webhook did not prove it came from the payments platform. Answer 401 and do nothing with it. */
export declare class WebhookSignatureError extends Error {
    constructor(message?: string);
}
