import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import Return from "../models/Return.js";
import { getSettings } from "../models/Settings.js";
import { notFound } from "../utils/AppError.js";
import AppError from "../utils/AppError.js";
import { can } from "../config/permissions.js";
import { escapeRegex, money, pageMeta, paging } from "../utils/format.js";
import { nextStatuses } from "../utils/orderStatus.js";
import { advanceOrder, cancelOrder } from "../services/orderService.js";
import { refundPayment } from "../services/refundService.js";
import { nextReturnStatuses, updateReturn } from "../services/returnService.js";
import { audit } from "../services/auditService.js";

export async function listOrders(req, res) {
  const { q, status, paymentStatus, ...rest } = req.valid.query;
  const p = paging(rest);
  const filter = {};
  if (status) filter.status = status;
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (q) {
    const pattern = new RegExp(`^${escapeRegex(q)}`, "i");
    filter.$or = [{ orderNumber: pattern }, { email: pattern }, { "shippingAddress.fullName": new RegExp(escapeRegex(q), "i") }];
  }
  const [orders, total] = await Promise.all([
    Order.find(filter)
      .select("orderNumber email shippingAddress.fullName items.quantity total currency status paymentStatus paymentMethod deliveryMethod createdAt")
      .sort({ createdAt: -1 })
      .skip(p.skip)
      .limit(p.limit)
      .lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ success: true, orders, ...pageMeta(p, total) });
}

export async function getOrder(req, res) {
  const order = await Order.findById(req.valid.params.id).populate("user", "name email").lean();
  if (!order) throw notFound("Order");
  const [payment, returns, settings] = await Promise.all([
    Payment.findById(order.payment).populate("refunds.by", "name").lean(),
    Return.find({ order: order._id }).sort({ createdAt: -1 }).lean(),
    getSettings(),
  ]);
  // Who the invoice is from. Sent with the order, because staff who print invoices may not be allowed to open the settings.
  const seller = (({ storeName, supportEmail, businessAddress, taxNumber }) => ({ storeName, supportEmail, businessAddress, taxNumber }))(settings);
  res.json({ success: true, order, payment, returns, seller, nextStatuses: nextStatuses(order) });
}

export async function updateStatus(req, res) {
  const { status, note, tracking } = req.valid.body;
  const order = await Order.findById(req.valid.params.id);
  if (!order) throw notFound("Order");
  const from = order.status;

  let refundDue = false;
  if (status === "cancelled") {
    if (!can(req.user, "orders.cancel")) throw new AppError(403, "Your role doesn't allow cancelling orders.", "FORBIDDEN");
    ({ refundDue } = await cancelOrder(order._id, { note, by: req.user._id }));
  } else {
    if (status === "shipped" && !tracking?.carrier && !tracking?.number) {
      throw new AppError(422, "Add the carrier or tracking number.", "VALIDATION", [{ field: "tracking.number", message: "Add the carrier or tracking number." }]);
    }
    await advanceOrder(order, status, { note, tracking: status === "shipped" ? tracking : undefined });
  }
  await audit(req, "order.status", { entity: "Order", entityId: order._id, summary: `${order.orderNumber}: ${from} to ${status}` });
  res.json({ success: true, refundDue });
}

export async function refundOrder(req, res) {
  const { amount, reason, key } = req.valid.body;
  const order = await Order.findById(req.valid.params.id).select("orderNumber currency").lean();
  if (!order) throw notFound("Order");
  await refundPayment({ orderId: order._id, amount, reason, key, by: req.user._id });
  await audit(req, "refund.create", {
    entity: "Order",
    entityId: order._id,
    summary: `${order.orderNumber}: ${money(amount, order.currency)}. ${reason}`,
  });
  res.status(201).json({ success: true });
}

export async function listPayments(req, res) {
  const { status, provider, ...rest } = req.valid.query;
  const p = paging(rest);
  const filter = { ...(status && { status }), ...(provider && { provider }) };
  const [payments, total] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate("order", "orderNumber email").lean(),
    Payment.countDocuments(filter),
  ]);
  res.json({ success: true, payments, ...pageMeta(p, total) });
}

export async function listReturns(req, res) {
  const { status, ...rest } = req.valid.query;
  const p = paging(rest);
  const filter = status ? { status } : {};
  const [returns, total] = await Promise.all([
    Return.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate("order", "orderNumber email currency").lean(),
    Return.countDocuments(filter),
  ]);
  res.json({ success: true, returns, ...pageMeta(p, total) });
}

export async function getReturn(req, res) {
  const doc = await Return.findById(req.valid.params.id).populate("order", "orderNumber email currency paymentMethod paymentStatus").populate("user", "name email").lean();
  if (!doc) throw notFound("Return");
  res.json({ success: true, return: doc, nextStatuses: nextReturnStatuses(doc.status) });
}

export async function updateReturnStatus(req, res) {
  const { status, staffNote, restock } = req.valid.body;
  if (status === "refunded" && !can(req.user, "refunds.create")) throw new AppError(403, "Your role doesn't allow refunds. Ask a manager to finish this return.", "FORBIDDEN");
  const doc = await updateReturn({ returnId: req.valid.params.id, status, staffNote, restock, by: req.user._id });
  await audit(req, `return.${status}`, { entity: "Return", entityId: doc._id, summary: staffNote || "" });
  res.json({ success: true, return: doc });
}
