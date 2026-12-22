import Cart from "../models/Cart.js";
import Coupon from "../models/Coupon.js";
import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import Product, { variantLabel } from "../models/Product.js";
import { getSettings } from "../models/Settings.js";
import AppError from "../utils/AppError.js";
import { env, features } from "../config/env.js";
import { withTransaction } from "../config/db.js";
import { randomCode } from "../utils/crypto.js";
import { computeTotals, couponProblem } from "../utils/pricing.js";
import { CANCELLABLE, nextStatuses } from "../utils/orderStatus.js";
import { moveStock } from "./inventoryService.js";
import { closeCheckout, createCheckout, getCheckout } from "./stripeService.js";
import { notifyStaff, notifyUser } from "./notificationService.js";
import { emails } from "./emailService.js";
import { money } from "../utils/format.js";
import { liveSales, salePrice, withSale } from "./saleService.js";

/** Joins repeated products (and options) into one line, so stock is checked against the full quantity. */
function mergeItems(items) {
  const totals = new Map();
  for (const { product, variant, quantity } of items) {
    const key = `${product}:${variant || ""}`;
    const seen = totals.get(key);
    totals.set(key, { product: String(product), variant: variant ? String(variant) : null, quantity: Math.min(99, (seen?.quantity || 0) + quantity) });
  }
  return [...totals.values()];
}

const couponUses = (code, { user, email }, session = null) =>
  Order.countDocuments({
    coupon: code,
    status: { $ne: "cancelled" },
    $or: [...(user ? [{ user }] : []), ...(email ? [{ email }] : [])],
  }).session(session);

/** Prices a cart from the database. The browser only ever supplies product IDs, quantities and a code. */
export async function quote({ items, couponCode, delivery = "standard", user = null, email = null }) {
  const settings = await getSettings();
  const wanted = mergeItems(items);
  const [products, sales] = await Promise.all([
    Product.find({ _id: { $in: wanted.map((i) => i.product) }, isActive: true, isArchived: false })
      .select("name slug price compareAtPrice images sku stock category options variants")
      .populate("category", "name slug color")
      .lean(),
    liveSales(),
  ]);
  // Today's prices: a timed sale running now is charged, one that has ended is not.
  const byId = new Map(products.map((p) => [String(p._id), withSale(p, sales)]));

  const lines = [];
  const issues = [];
  for (const { product: id, variant: variantId, quantity } of wanted) {
    const product = byId.get(id);
    if (!product) {
      issues.push({ product: id, variant: variantId, code: "UNAVAILABLE", message: "An item in your cart is no longer sold and was left out." });
      continue;
    }
    // A product with options is sold one option at a time; one without them has no options to choose.
    const variant = product.variants?.length ? product.variants.find((v) => String(v._id) === variantId) : null;
    if (product.variants?.length ? !variant : variantId) {
      const choose = product.variants?.length && !variantId;
      issues.push({
        product: id,
        variant: variantId,
        code: choose ? "CHOOSE_OPTION" : "UNAVAILABLE",
        message: choose ? `Choose ${product.options.map((o) => o.name.toLowerCase()).join(" and ")} for ${product.name}.` : `That option of ${product.name} is no longer sold and was left out.`,
      });
      continue;
    }
    const label = variantLabel(variant);
    const fullName = label ? `${product.name} (${label})` : product.name;
    const stock = variant ? variant.stock : product.stock;
    const unitPrice = variant?.price ?? product.price;
    const available = Math.min(quantity, stock);
    if (available < quantity) {
      issues.push({
        product: id,
        variant: variantId,
        code: available ? "LOW_STOCK" : "OUT_OF_STOCK",
        available,
        message: available ? `Only ${available} left of ${fullName}.` : `${fullName} is out of stock.`,
      });
    }
    lines.push({
      product: id,
      variant: variant ? variantId : null,
      variantLabel: label,
      name: product.name,
      slug: product.slug,
      sku: variant?.sku || product.sku,
      image: product.images[variant?.image ?? 0]?.url || product.images[0]?.url || "",
      category: product.category,
      unitPrice,
      percentOff: product.sale?.percentOff || 0, // a timed sale's cut, already in unitPrice
      quantity,
      stock,
      lineTotal: unitPrice * quantity,
    });
  }

  let coupon = null;
  let couponError = null;
  if (couponCode) {
    const code = couponCode.toUpperCase();
    const found = await Coupon.findOne({ code }).lean();
    const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
    const timesUsed = found && (user || email) ? await couponUses(code, { user, email }) : 0;
    couponError = couponProblem(found, { subtotal, timesUsed });
    if (!couponError) coupon = found;
  }

  return {
    lines,
    issues,
    coupon: coupon?.code || null,
    couponError,
    currency: env.currency,
    ...computeTotals({ lines, coupon, settings, delivery }),
    settings,
  };
}

export async function createOrder({ user, email, items, shippingAddress, couponCode, delivery = "standard", paymentMethod, expectedTotal, idempotencyKey, note }) {
  const owner = user?._id || null;
  const replay = async () => {
    const existing = await Order.findOne({ idempotencyKey });
    if (!existing) return null;
    if (String(existing.user) !== String(owner) || existing.email !== email) {
      throw new AppError(409, "This checkout was already used. Reload the page and try again.", "IDEMPOTENCY");
    }
    return existing;
  };

  let order = await replay();
  let isNew = false;
  if (!order) {
    const priced = await quote({ items, couponCode, delivery, user: owner, email });
    if (!priced.lines.length) throw new AppError(409, "Your cart is empty.", "CART_CHANGED");
    if (priced.delivery !== delivery) throw new AppError(409, "Express delivery isn't available right now. Choose standard delivery.", "CART_CHANGED");
    if (priced.issues.length) throw new AppError(409, priced.issues[0].message, "CART_CHANGED", priced.issues);
    if (couponCode && priced.couponError) throw new AppError(409, priced.couponError, "COUPON");
    if (priced.total !== expectedTotal) {
      throw new AppError(409, `Prices changed while you were checking out. The total is now ${money(priced.total)}.`, "CART_CHANGED");
    }
    if (paymentMethod === "cod" && !priced.settings.codEnabled) throw new AppError(409, "Cash on delivery isn't available.", "PAYMENT_METHOD");
    if (paymentMethod === "stripe" && !features.stripe) throw new AppError(409, "Card payment isn't available.", "PAYMENT_METHOD");

    try {
      order = await withTransaction((session) =>
        placeOrder(session, { priced, owner, email, shippingAddress, paymentMethod, idempotencyKey, note })
      );
      isNew = true;
    } catch (error) {
      // Two identical requests at once: the loser returns the winner's order.
      if (error?.code !== 11000) throw error;
      order = await replay();
      if (!order) throw error;
    }
    if (isNew && paymentMethod === "cod") await announce(order);
  }

  return { order, checkoutUrl: order.paymentMethod === "stripe" ? await paymentPage(order) : null };
}

async function placeOrder(session, { priced, owner, email, shippingAddress, paymentMethod, idempotencyKey, note }) {
  const orderNumber = `L${randomCode(9)}`;
  const status = paymentMethod === "cod" ? "confirmed" : "pending";

  if (priced.coupon) {
    // Taking the coupon first makes simultaneous uses conflict, so the limits below hold.
    const coupon = await Coupon.findOneAndUpdate({ code: priced.coupon }, { $inc: { usedCount: 1 } }, { session, returnDocument: "before" });
    const problem = couponProblem(coupon, {
      subtotal: priced.subtotal,
      timesUsed: await couponUses(priced.coupon, { user: owner, email }, session),
    });
    if (problem) throw new AppError(409, problem, "COUPON");
  }

  const [order] = await Order.create(
    [
      {
        orderNumber,
        user: owner,
        email,
        items: priced.lines.map(({ product, variant, variantLabel: label, name, image, sku, quantity, unitPrice }) => ({ product, variant, variantLabel: label, name, image, sku, quantity, unitPrice })),
        shippingAddress,
        currency: priced.currency,
        subtotal: priced.subtotal,
        discount: priced.discount,
        shippingFee: priced.shippingFee,
        deliveryMethod: priced.delivery,
        deliveryDays: (({ minDays, maxDays }) => ({ min: minDays, max: maxDays }))(priced.deliveryOptions.find((o) => o.id === priced.delivery)),
        tax: priced.tax,
        total: priced.total,
        coupon: priced.coupon,
        status,
        paymentMethod,
        statusHistory: [{ status }],
        note,
        idempotencyKey,
      },
    ],
    { session }
  );

  for (const line of priced.lines) {
    const product = await moveStock(session, { product: line.product, variant: line.variant, change: -line.quantity, type: "sale", order: order._id, onlyIfOnSale: true });
    const regular = line.variant ? (product.variants.id(line.variant)?.price ?? product.price) : product.price;
    const price = line.percentOff ? salePrice(regular, line.percentOff) : regular;
    if (price !== line.unitPrice) throw new AppError(409, "A price just changed. Review your cart and try again.", "CART_CHANGED");
  }

  const [payment] = await Payment.create(
    [{ order: order._id, provider: paymentMethod, amount: priced.total, currency: priced.currency }],
    { session }
  );
  order.payment = payment._id;
  await order.save({ session });
  if (owner) await Cart.updateOne({ user: owner }, { $set: { items: [] } }, { session });
  return order;
}

/** The provider's payment page for an unpaid order: the open one if there is one, otherwise a new one. */
export async function paymentPage(order) {
  if (order.status !== "pending" || order.paymentStatus !== "pending") return null;
  const payment = await Payment.findById(order.payment);
  try {
    if (payment.checkoutSessionId) {
      const open = await getCheckout(payment.checkoutSessionId);
      return open.status === "open" ? open.url : null;
    }
    const checkout = await createCheckout(order, payment);
    payment.checkoutSessionId = checkout.id;
    await payment.save();
    return checkout.url;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error(JSON.stringify({ level: "error", message: "Checkout session failed", order: order.orderNumber, reason: error.message }));
    await cancelOrder(order._id, { note: "The payment page could not be opened" });
    throw new AppError(502, "The payment page couldn't be opened, and you haven't been charged. Try again in a moment.", "PAYMENT_PROVIDER");
  }
}

async function announce(order) {
  await Promise.all([
    notifyUser(order.user, { type: "order", title: `Order ${order.orderNumber} is confirmed`, link: `/account/orders/${order._id}` }),
    notifyStaff("orders.read", {
      type: "order",
      title: `New order ${order.orderNumber}`,
      body: `${order.items.length} ${order.items.length === 1 ? "item" : "items"}, ${money(order.total, order.currency)}`,
      link: `/orders/${order._id}`,
    }),
    alertLowStock(order),
  ]);
  emails.orderConfirmed(order);
}

async function alertLowStock(order) {
  const low = await Product.find({
    _id: { $in: order.items.map((i) => i.product) },
    $expr: { $lte: ["$stock", "$lowStockThreshold"] },
  }).select("name stock");
  for (const product of low) {
    await notifyStaff("inventory.read", {
      type: "stock",
      title: product.stock ? `Only ${product.stock} left: ${product.name}` : `Sold out: ${product.name}`,
      link: "/inventory?stock=low",
    });
  }
}

/** Called only for payments the provider itself has confirmed. Safe to call twice for the same payment. */
export async function markPaid({ paymentId, transactionId, amount, currency }) {
  const outcome = await withTransaction(async (session) => {
    const payment = await Payment.findById(paymentId).session(session);
    if (!payment || !["pending", "failed"].includes(payment.status)) return null;
    if (payment.amount !== amount || payment.currency.toUpperCase() !== currency.toUpperCase()) {
      return { mismatch: true, order: await Order.findById(payment.order).session(session) };
    }
    payment.set({ status: "paid", transactionId, paidAt: new Date() });
    await payment.save({ session });

    const order = await Order.findById(payment.order).session(session);
    order.paymentStatus = "paid";
    const late = order.status === "cancelled";
    if (order.status === "pending") {
      order.status = "confirmed";
      order.statusHistory.push({ status: "confirmed", note: "Payment received" });
    }
    await order.save({ session });
    return { order, late };
  });

  if (!outcome) return;
  if (outcome.mismatch || outcome.late) {
    await notifyStaff("payments.read", {
      type: "payment",
      title: outcome.mismatch ? `Payment amount doesn't match ${outcome.order.orderNumber}` : `Refund needed: ${outcome.order.orderNumber} was paid after it was cancelled`,
      link: `/orders/${outcome.order._id}`,
    });
    return;
  }
  await announce(outcome.order);
}

/**
 * Cancels an order, returns its stock and frees its coupon, all or nothing.
 * `from` limits which statuses may be cancelled; the check and the change are one atomic update.
 */
export async function cancelOrder(orderId, { from = CANCELLABLE, note = "", by } = {}) {
  const order = await withTransaction(async (session) => {
    const updated = await Order.findOneAndUpdate(
      { _id: orderId, status: { $in: from } },
      { $set: { status: "cancelled" }, $push: { statusHistory: { status: "cancelled", note, at: new Date() } } },
      { session, returnDocument: "after" }
    );
    if (!updated) throw new AppError(409, "This order can no longer be cancelled.", "ORDER_STATUS");
    for (const item of updated.items) {
      await moveStock(session, { product: item.product, variant: item.variant, change: item.quantity, type: "cancellation", order: updated._id, by });
    }
    if (updated.coupon) await Coupon.updateOne({ code: updated.coupon, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } }, { session });
    if (updated.paymentStatus === "pending") {
      updated.paymentStatus = "failed";
      await updated.save({ session });
      await Payment.updateOne({ _id: updated.payment, status: "pending" }, { $set: { status: "failed" } }, { session });
    }
    return updated;
  });

  const payment = await Payment.findById(order.payment);
  if (order.paymentMethod === "stripe" && payment?.status === "failed") await closeCheckout(payment.checkoutSessionId);

  const refundDue = order.paymentStatus === "paid" || order.paymentStatus === "partially_refunded";
  await Promise.all([
    notifyUser(order.user, { type: "order", title: `Order ${order.orderNumber} was cancelled`, link: `/account/orders/${order._id}` }),
    refundDue &&
      notifyStaff("refunds.create", {
        type: "payment",
        title: `Refund needed: ${order.orderNumber} was cancelled after payment`,
        body: money(order.total, order.currency),
        link: `/orders/${order._id}`,
      }),
  ]);
  return { order, refundDue };
}

const UPDATE_COPY = {
  processing: { heading: "We're packing your order", line: "Your order is being prepared and will ship soon." },
  shipped: { heading: "Your order is on its way", line: "Your order has been handed to the courier." },
  delivered: { heading: "Your order was delivered", line: "We hope everything arrived as expected. You can request a return from your order page." },
};

export async function advanceOrder(order, status, { tracking, note = "" } = {}) {
  if (!nextStatuses(order).includes(status) || status === "cancelled") {
    throw new AppError(409, `An order that is ${order.status} can't be changed to ${status}.`, "ORDER_STATUS");
  }
  const set = { status };
  if (tracking) set.tracking = tracking;
  if (status === "delivered") set.deliveredAt = new Date();

  const updated = await withTransaction(async (session) => {
    const cashCollected = status === "delivered" && order.paymentMethod === "cod" && order.paymentStatus === "pending";
    if (cashCollected) set.paymentStatus = "paid";
    const doc = await Order.findOneAndUpdate(
      { _id: order._id, status: order.status },
      { $set: set, $push: { statusHistory: { status, note, at: new Date() } } },
      { session, returnDocument: "after" }
    );
    if (!doc) throw new AppError(409, "Someone else just changed this order. Reload it and try again.", "CONFLICT");
    if (cashCollected) await Payment.updateOne({ _id: doc.payment }, { $set: { status: "paid", paidAt: new Date() } }, { session });
    return doc;
  });

  const copy = UPDATE_COPY[status];
  if (copy) {
    const lines = [copy.line];
    if (status === "shipped" && updated.tracking?.number) lines.push(`${updated.tracking.carrier || "Tracking"}: ${updated.tracking.number}`);
    await notifyUser(updated.user, { type: "order", title: `${copy.heading}: ${updated.orderNumber}`, link: `/account/orders/${updated._id}` });
    emails.orderUpdate(updated, copy.heading, lines);
  }
  return updated;
}

/** Catches unpaid orders whose webhook never arrived, so their stock is not held for ever. */
export async function settleStalePayments() {
  if (!features.stripe) return;
  const stale = await Payment.find({ provider: "stripe", status: "pending", createdAt: { $lt: new Date(Date.now() - 45 * 60_000) } }).limit(50);
  for (const payment of stale) {
    try {
      const checkout = payment.checkoutSessionId ? await getCheckout(payment.checkoutSessionId) : null;
      if (checkout?.payment_status === "paid") {
        await markPaid({ paymentId: payment._id, transactionId: checkout.payment_intent, amount: checkout.amount_total, currency: checkout.currency });
      } else if (!checkout || checkout.status === "expired") {
        await cancelOrder(payment.order, { from: ["pending"], note: "Payment wasn't completed in time" });
      }
    } catch (error) {
      console.error(JSON.stringify({ level: "error", message: "Stale payment check failed", payment: String(payment._id), reason: error.message }));
    }
  }
}
