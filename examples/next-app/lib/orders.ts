// A stand-in for your database: one order, kept in memory. Replace with your own storage.
export interface Order { id: string; total: string; attempt: number; checkoutId: string | null; paid: boolean; seenEvents: Set<string> }

const orders = new Map<string, Order>([["1001", { id: "1001", total: "25.00", attempt: 1, checkoutId: null, paid: false, seenEvents: new Set() }]]);

export const db = {
  get: async (id: string) => orders.get(id) ?? null,
  setCheckoutId: async (id: string, checkoutId: string) => void (orders.get(id)!.checkoutId = checkoutId),
  byCheckoutId: async (checkoutId: string) => [...orders.values()].find((o) => o.checkoutId === checkoutId) ?? null,
  markPaid: async (id: string, eventId: string) => {
    const o = orders.get(id);
    if (!o || o.seenEvents.has(eventId)) return; // duplicates are ignored
    o.seenEvents.add(eventId);
    o.paid = true; // paid is final
  },
  nextAttempt: async (id: string, eventId: string) => {
    const o = orders.get(id);
    if (!o || o.paid || o.seenEvents.has(eventId)) return; // an expired after paid is ignored
    o.seenEvents.add(eventId);
    o.attempt += 1; // the next click gets a new checkout
  },
};
