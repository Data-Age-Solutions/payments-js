"use client";
/**
 * For your return page: reads ?checkout= and asks YOUR status route (your own record, set by the webhook). Polls every
 * 3 seconds for up to 60 seconds while the order is still open. It never marks anything paid itself.
 */
import { useEffect, useState } from "react";
import { checkoutIdFromLocation, nextPoll, wasCancelled } from "./logic.js";
export function usePaymentResult({ endpoint }) {
    const [status, setStatus] = useState("loading");
    const [orderReference, setOrderReference] = useState(null);
    useEffect(() => {
        const id = checkoutIdFromLocation(window.location.search);
        if (!id) {
            setStatus("error");
            return;
        }
        const left = wasCancelled(window.location.search);
        let cancelled = false;
        let timer;
        const started = Date.now();
        const ask = async () => {
            try {
                const res = await fetch(`${endpoint}?checkout=${encodeURIComponent(id)}`, { cache: "no-store" });
                if (!res.ok)
                    throw new Error(String(res.status));
                const data = (await res.json());
                if (cancelled)
                    return;
                setOrderReference(data.orderReference ?? null);
                const next = nextPoll(data.status, Date.now() - started);
                const shown = data.status === "open" && left ? "cancelled" : data.status;
                if (next === "stop")
                    setStatus(data.status === "open" ? (left ? "cancelled" : "timeout") : data.status);
                else {
                    setStatus(shown);
                    timer = setTimeout(ask, next);
                }
            }
            catch {
                if (!cancelled)
                    setStatus("error");
            }
        };
        void ask();
        return () => {
            cancelled = true;
            if (timer)
                clearTimeout(timer);
        };
    }, [endpoint]);
    return { status, orderReference };
}
