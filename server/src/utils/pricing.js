// Every amount here is an integer in minor currency units.

export function couponProblem(coupon, { subtotal, timesUsed = 0, now = new Date() }) {
  if (!coupon || !coupon.isActive) return "This code isn't valid.";
  if (coupon.startsAt && coupon.startsAt > now) return "This code isn't active yet.";
  if (coupon.expiresAt && coupon.expiresAt <= now) return "This code has expired.";
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) return "This code has been fully used.";
  if (coupon.perCustomerLimit !== null && timesUsed >= coupon.perCustomerLimit) return "You have already used this code.";
  if (subtotal < coupon.minSubtotal) return "Your order is below this code's minimum.";
  return null;
}

export function discountFor(coupon, subtotal) {
  if (!coupon) return 0;
  let discount = coupon.type === "percent" ? Math.floor((subtotal * coupon.value) / 100) : coupon.value;
  if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) discount = Math.min(discount, coupon.maxDiscount);
  return Math.min(discount, subtotal);
}

export function computeTotals({ lines, coupon = null, settings }) {
  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const discount = discountFor(coupon, subtotal);
  const goods = subtotal - discount;
  const freeShipping = settings.freeShippingThreshold > 0 && goods >= settings.freeShippingThreshold;
  const shippingFee = lines.length === 0 || freeShipping ? 0 : settings.shippingFee;
  const tax = Math.round((goods * settings.taxRateBps) / 10_000);
  return { subtotal, discount, shippingFee, tax, total: goods + shippingFee + tax };
}

/** What a customer actually paid for some of an order's items: their share after discount, plus tax. Shipping is excluded. */
export function refundValue(order, lines) {
  if (!order.subtotal) return 0;
  const gross = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  return Math.floor((gross * (order.subtotal - order.discount + order.tax)) / order.subtotal);
}
