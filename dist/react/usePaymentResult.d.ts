import { type ResultStatus } from "./logic.ts";
export type PaymentResultState = "loading" | ResultStatus | "error" | "timeout";
export declare function usePaymentResult({ endpoint }: {
    endpoint: string;
}): {
    status: PaymentResultState;
    orderReference: string | null;
};
