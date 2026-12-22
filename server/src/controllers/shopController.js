import Cart from "../models/Cart.js";
import Order from "../models/Order.js";
import Return from "../models/Return.js";
import { getSettings } from "../models/Settings.js";
import AppError, { notFound } from "../utils/AppError.js";
import { pageMeta, paging } from "../utils/format.js";
import { CUSTOMER_CANCELLABLE } from "../utils/orderStatus.js";
import * as orders from "../services/orderService.js";
import { requestReturn, returnDeadline } from "../services/returnService.js";
import { syncProviderRefunds } from "../services/refundService.js";
import { readWebhook } from "../services/stripeService.js";

// --- Cart ---

export async function getCart(req, res) {
  const cart = await Cart.findOne({ user: req.user._id }).lean();
  res.json({ success: true, items: cart?.items || [] });
}

const saveCart = (user, items) =>
  Cart.findOneAndUpdate({ user }, { $set: { items } }, { upsert: true, returnDocument: "after", runValidators: true }).lean();

const keyOf = (i) => `${i.product}:${i.variant || ""}`;
const unique = (items) => [...new Map(items.map((i) => [keyOf(i), { product: i.product, variant: i.variant || null, quantity: i.quantity }])).values()];

export async function replaceCart(req, res) {
  const cart = await saveCart(req.user._id, unique(req.valid.body.items || []));
  res.json({ success: true, items: cart.items });
}

/** Joins the cart a guest filled before signing in with the saved one. The larger quantity wins, so signing in twice doesn't double it. */
export async function mergeCart(req, res) {
  const saved = await Cart.findOne({ user: req.user._id }).lean();
  const merged = new Map((saved?.items || []).map((i) => [keyOf(i), { product: i.product, variant: i.variant || null, quantity: i.quantity }]));
  for (const item of req.valid.body.items || []) {
    const key = keyOf(item);
    merged.set(key, { product: item.product, variant: item.variant || null, quantity: Math.max(merged.get(key)?.quantity || 0, item.quantity) });
  }
  const cart = await saveCart(req.user._id, [...merged.values()].slice(0, 50));
  res.json({ success: true, items: cart.items });
}

export async function quoteCart(req, res) {
  const { items = [], couponCode, delivery } = req.valid.body;
  const { settings: _settings, ...quote } = await orders.quote({ items, couponCode, delivery, user: req.user?._id, email: req.user?.email });
  res.json({ success: true, quote });
}

// --- Orders ---

export async function createOrder(req, res) {
  const { email: guestEmail, ...input } = req.valid.body;
  const email = req.user?.email || guestEmail;
  if (!email) throw new AppError(422, "Enter your email address.", "VALIDATION", [{ field: "email", message: "Enter your email address." }]);
  const { order, checkoutUrl } = await orders.createOrder({ ...input, user: req.user, email });
  res.status(201).json({
    success: true,
    order: { id: order._id, orderNumber: order.orderNumber, status: order.status, total: order.total, currency: order.currency },
    checkoutUrl,
  });
}

export async function listMyOrders(req, res) {
  const p = paging({ limit: 10, ...req.valid.query });
  const filter = { user: req.user._id };
  const [rows, total] = await Promise.all([
    Order.find(filter).select("orderNumber items total currency status paymentStatus paymentMethod createdAt").sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ success: true, orders: rows, ...pageMeta(p, total) });
}

export async function getMyOrder(req, res) {
  // Filtering by owner means someone else's order looks the same as one that doesn't exist.
  const order = await Order.findOne({ _id: req.valid.params.id, user: req.user._id }).select("-payment");
  if (!order) throw notFound("Order");
  const [returns, { returnWindowDays }] = await Promise.all([
    Return.find({ order: order._id }).select("-user").sort({ createdAt: -1 }).lean(),
    getSettings(),
  ]);
  const deadline = returnDeadline(order, returnWindowDays);
  res.json({
    success: true,
    order,
    returns,
    canCancel: CUSTOMER_CANCELLABLE.includes(order.status),
    canPay: order.paymentMethod === "stripe" && order.status === "pending" && order.paymentStatus === "pending",
    returnUntil: deadline && deadline > new Date() ? deadline : null,
  });
}

export async function cancelMyOrder(req, res) {
  const owned = await Order.exists({ _id: req.valid.params.id, user: req.user._id });
  if (!owned) throw notFound("Order");
  const { refundDue } = await orders.cancelOrder(owned._id, { from: CUSTOMER_CANCELLABLE, note: "Cancelled by customer" });
  res.json({ success: true, message: refundDue ? "Your order is cancelled. We'll refund your payment." : "Your order is cancelled." });
}

/** Works without an account. It never returns the name, address or phone number. */
export async function trackOrder(req, res) {
  const order = await Order.findOne(req.valid.body).lean();
  if (!order) throw new AppError(404, "No order matches that number and email address.", "NOT_FOUND");
  const { orderNumber, status, paymentStatus, paymentMethod, statusHistory, tracking, createdAt, total, currency } = order;
  res.json({
    success: true,
    order: {
      orderNumber, status, paymentStatus, paymentMethod, tracking, createdAt, total, currency,
      statusHistory: statusHistory.map(({ status: s, at }) => ({ status: s, at })),
      items: order.items.map(({ name, variantLabel, image, quantity }) => ({ name, variantLabel, image, quantity })),
    },
  });
}

export async function createReturn(req, res) {
  const { orderId, items, reason, details } = req.valid.body;
  const doc = await requestReturn({ user: req.user, orderId, items, reason, details });
  res.status(201).json({ success: true, return: doc });
}

export async function listMyReturns(req, res) {
  const returns = await Return.find({ user: req.user._id }).select("-user").populate("order", "orderNumber currency").sort({ createdAt: -1 }).lean();
  res.json({ success: true, returns });
}

// --- Payments ---

/** Reopens the payment page of an order the customer hasn't paid yet. */
export async function payOrder(req, res) {
  const order = await Order.findOne({ _id: req.valid.body.orderId, user: req.user._id });
  if (!order) throw notFound("Order");
  const url = order.paymentMethod === "stripe" ? await orders.paymentPage(order) : null;
  if (!url) throw new AppError(409, "This order isn't waiting for payment.", "NOT_PAYABLE");
  res.json({ success: true, checkoutUrl: url });
}

/** The only place an online payment is accepted as real. Every action below is safe to repeat, because Stripe retries. */
export async function stripeWebhook(req, res) {
  const event = readWebhook(req.body, req.get("stripe-signature") || "");
  const object = event.data.object;

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      if (object.payment_status === "paid" && object.metadata?.paymentId) {
        await orders.markPaid({
          paymentId: object.metadata.paymentId,
          transactionId: object.payment_intent,
          amount: object.amount_total,
          currency: object.currency,
        });
      }
      break;
    case "checkout.session.expired":
    case "checkout.session.async_payment_failed":
      if (object.metadata?.orderId) {
        await orders.cancelOrder(object.metadata.orderId, { from: ["pending"], note: "Payment wasn't completed" }).catch((error) => {
          if (error.code !== "ORDER_STATUS") throw error; // already cancelled or paid
        });
      }
      break;
    case "charge.refunded":
      await syncProviderRefunds({ transactionId: object.payment_intent, totalRefunded: object.amount_refunded });
      break;
  }
  res.json({ received: true });
}
