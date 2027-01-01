import { formatNPR } from "./leads-format";

/**
 * What a payment form can take now. Payments still pending are on their way, so
 * the server takes them off what is left to pay (payment_refusal), and so does this.
 */
export function paymentRoom(left: number, pending: number) {
  const now = Math.max(Math.round((left - pending) * 100) / 100, 0);
  return {
    now,
    /** The line under the amount. */
    hint:
      pending > 0
        ? `${formatNPR(now)} can be taken now (${formatNPR(pending)} pending)`
        : `Left to pay ${formatNPR(left)}`,
    /** Why the amount can't be taken, or null. With nothing to take, said before an amount is typed. */
    error(amount: string): string | null {
      if (left <= 0) return "Nothing left to pay";
      if (now <= 0) {
        return `Pending payments (${formatNPR(pending)}) cover everything left. Confirm or void them first.`;
      }
      if (Number(amount) <= now) return null;
      return pending > 0
        ? `More than can be taken now (${formatNPR(now)}, with ${formatNPR(pending)} pending)`
        : `More than left to pay (${formatNPR(left)})`;
    },
  };
}
