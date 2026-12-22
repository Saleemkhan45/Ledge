export const ORDER_STATUSES = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];

const NEXT = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

/**
 * Statuses an order may move to by hand. An unpaid online order cannot be confirmed by staff:
 * only the payment provider's signed webhook does that.
 */
export function nextStatuses(order) {
  const options = NEXT[order.status] || [];
  if (order.paymentMethod !== "cod" && order.paymentStatus === "pending") {
    return options.filter((s) => s === "cancelled");
  }
  return options;
}

export const CANCELLABLE = ORDER_STATUSES.filter((s) => NEXT[s].includes("cancelled"));
export const CUSTOMER_CANCELLABLE = ["pending", "confirmed"];
