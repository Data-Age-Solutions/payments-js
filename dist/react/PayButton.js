"use client";
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * A pay button: asks YOUR checkout route for a checkout, then sends the customer to the hosted payment page (only if
 * the address is on your payments origin). One request at a time, so a double click never starts two checkouts.
 */
import { useMemo, useRef, useState } from "react";
import { createCheckoutStarter, startCheckout } from "./logic.js";
export function PayButton({ endpoint, body, paymentsOrigin, className, children = "Pay", workingLabel = "Starting payment…", onError }) {
    const [working, setWorking] = useState(false);
    const [error, setError] = useState(null);
    const latest = useRef({ endpoint, body, paymentsOrigin });
    latest.current = { endpoint, body, paymentsOrigin };
    const start = useMemo(() => createCheckoutStarter(() => startCheckout(latest.current)), []);
    async function onClick() {
        setError(null);
        setWorking(true);
        try {
            const url = await start();
            if (url)
                window.location.assign(url); // stay "working" while the browser leaves
            else
                setWorking(false);
        }
        catch (err) {
            const e = err instanceof Error ? err : new Error(String(err));
            setError(e.message);
            setWorking(false);
            onError?.(e);
        }
    }
    return (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: className, onClick: onClick, disabled: working, "aria-busy": working, children: working ? workingLabel : children }), error && (_jsx("p", { role: "alert", "data-payments-error": "", children: error }))] }));
}
