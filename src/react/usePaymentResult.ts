"use client";
/**
 * For your return page: reads ?checkout= and asks YOUR status route (your own record, set by the webhook). Polls every
 * 3 seconds for up to 60 seconds while the order is still open. It never marks anything paid itself.
 */
import { useEffect, useState } from "react";
import { checkoutIdFromLocation, nextPoll, wasCancelled, type ResultStatus } from "./logic.ts";

/**
 * "cancelled": the customer left the payment page without paying. It still polls, because a payment approved on a
 * phone can complete later: the state turns to "paid" if it does.
 */
export type PaymentResultState = "loading" | ResultStatus | "cancelled" | "error" | "timeout";

export function usePaymentResult({ endpoint }: { endpoint: string }): { status: PaymentResultState; orderReference: string | null } {
  const [status, setStatus] = useState<PaymentResultState>("loading");
  const [orderReference, setOrderReference] = useState<string | null>(null);

  useEffect(() => {
    const id = checkoutIdFromLocation(window.location.search);
    if (!id) {
      setStatus("error");
      return;
    }
    const left = wasCancelled(window.location.search);
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const ask = async () => {
      try {
        const res = await fetch(`${endpoint}?checkout=${encodeURIComponent(id)}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { status: ResultStatus; orderReference?: string };
        if (cancelled) return;
        setOrderReference(data.orderReference ?? null);
        const next = nextPoll(data.status, Date.now() - started);
        const shown: PaymentResultState = data.status === "open" && left ? "cancelled" : data.status;
        if (next === "stop") setStatus(data.status === "open" ? (left ? "cancelled" : "timeout") : data.status);
        else {
          setStatus(shown);
          timer = setTimeout(ask, next);
        }
      } catch {
        if (!cancelled) setStatus("error");
      }
    };
    void ask();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [endpoint]);

  return { status, orderReference };
}
