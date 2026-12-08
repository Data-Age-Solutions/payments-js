"use client";
/**
 * A pay button: asks YOUR checkout route for a checkout, then sends the customer to the hosted payment page (only if
 * the address is on your payments origin). One request at a time, so a double click never starts two checkouts.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { createCheckoutStarter, startCheckout } from "./logic.ts";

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

export function PayButton({ endpoint, body, paymentsOrigin, className, children = "Pay", workingLabel = "Starting payment…", onError }: PayButtonProps) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef({ endpoint, body, paymentsOrigin });
  latest.current = { endpoint, body, paymentsOrigin };
  const start = useMemo(() => createCheckoutStarter(() => startCheckout(latest.current)), []);

  async function onClick() {
    setError(null);
    setWorking(true);
    try {
      const url = await start();
      if (url) window.location.assign(url); // stay "working" while the browser leaves
      else setWorking(false);
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      setError(e.message);
      setWorking(false);
      onError?.(e);
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={onClick} disabled={working} aria-busy={working}>
        {working ? workingLabel : children}
      </button>
      {error && (
        <p role="alert" data-payments-error="">
          {error}
        </p>
      )}
    </>
  );
}
