"use client";
/**
 * For your return page: reads ?checkout= and asks YOUR status route (your own record, set by the webhook). Polls every
 * 3 seconds for up to 60 seconds while the order is still open. It never marks anything paid itself.
 */
import { useEffect, useState } from "react";
import { checkoutIdFromLocation, nextPoll, type ResultStatus } from "./logic.ts";

export type PaymentResultState = "loading" | ResultStatus | "error" | "timeout";

export function usePaymentResult({ endpoint }: { endpoint: string }): { status: PaymentResultState; orderReference: string | null } {
  const [status, setStatus] = useState<PaymentResultState>("loading");
  const [orderReference, setOrderReference] = useState<string | null>(null);

  useEffect(() => {
    const id = checkoutIdFromLocation(window.location.search);
    if (!id) {
      setStatus("error");
      return;
    }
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
        if (next === "stop") setStatus(data.status === "open" ? "timeout" : data.status);
        else {
          setStatus(data.status);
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
