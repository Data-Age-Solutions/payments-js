import { type ResultStatus } from "./logic.ts";
/**
 * "cancelled": the customer left the payment page without paying. It still polls, because a payment approved on a
 * phone can complete later: the state turns to "paid" if it does.
 */
export type PaymentResultState = "loading" | ResultStatus | "cancelled" | "error" | "timeout";
export declare function usePaymentResult({ endpoint }: {
    endpoint: string;
}): {
    status: PaymentResultState;
    orderReference: string | null;
};
