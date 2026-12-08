/**
 * A pay button: asks YOUR checkout route for a checkout, then sends the customer to the hosted payment page (only if
 * the address is on your payments origin). One request at a time, so a double click never starts two checkouts.
 */
import { type ReactNode } from "react";
export interface PayButtonProps {
    /** Your checkout route, for example "/api/payments/checkout". */
    endpoint: string;
    /** What your route needs to price the order, for example { orderId: "1001" }. Never an amount. */
    body: unknown;
    /** The payments service origin, for example process.env.NEXT_PUBLIC_PAYMENTS_ORIGIN. */
    paymentsOrigin: string;
    className?: string;
    children?: ReactNode;
    /** Shown while the checkout is being created. */
    workingLabel?: ReactNode;
    onError?: (error: Error) => void;
}
export declare function PayButton({ endpoint, body, paymentsOrigin, className, children, workingLabel, onError }: PayButtonProps): import("react").JSX.Element;
