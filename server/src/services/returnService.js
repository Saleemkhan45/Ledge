import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Return from "../models/Return.js";
import { getSettings } from "../models/Settings.js";
import AppError, { notFound } from "../utils/AppError.js";
import { withTransaction } from "../config/db.js";
import { refundValue } from "../utils/pricing.js";
import { moveStock } from "./inventoryService.js";
import { refundPayment } from "./refundService.js";
import { notifyStaff, notifyUser } from "./notificationService.js";
import { emails } from "./emailService.js";

const DAY = 24 * 60 * 60 * 1000;

export function returnDeadline(order, windowDays) {
  return order.status === "delivered" && order.deliveredAt ? new Date(order.deliveredAt.getTime() + windowDays * DAY) : null;
}

export async function requestReturn({ user, orderId, items, reason, details }) {
  const { returnWindowDays } = await getSettings();

  const created = await withTransaction(async (session) => {
    const order = await Order.findOneAndUpdate(
      { _id: orderId, user: user._id },
      { $inc: { returnRevision: 1 } },
      { session, returnDocument: "after" }
    );
    if (!order) throw notFound("Order");
    const deadline = returnDeadline(order, returnWindowDays);
    if (!deadline) throw new AppError(409, "You can request a return once the order is delivered.", "RETURN");
    if (deadline < new Date()) throw new AppError(409, `Returns are open for ${returnWindowDays} days after delivery.`, "RETURN");

    const earlier = await Return.find({ order: order._id, status: { $ne: "rejected" } }).session(session);
    const lines = [];
    const seen = new Set();
    for (const { orderItem, quantity } of items) {
      const item = order.items.id(orderItem);
      if (!item || seen.has(orderItem)) throw new AppError(422, "Choose items from this order.", "RETURN");
      seen.add(orderItem);
      const already = earlier.flatMap((r) => r.items).filter((i) => i.orderItem.equals(item._id)).reduce((sum, i) => sum + i.quantity, 0);
      if (quantity > item.quantity - already) {
        throw new AppError(409, `You can return at most ${item.quantity - already} of ${item.name}.`, "RETURN");
      }
      lines.push({ orderItem: item._id, product: item.product, variant: item.variant || null, name: item.variantLabel ? `${item.name} (${item.variantLabel})` : item.name, quantity, unitPrice: item.unitPrice });
    }
    const [doc] = await Return.create(
      [{ order: order._id, user: user._id, items: lines, reason, details, refundAmount: refundValue(order, lines) }],
      { session }
    );
    return { doc, order };
  });

  await notifyStaff("returns.read", { type: "return", title: `Return requested for ${created.order.orderNumber}`, link: `/returns/${created.doc._id}` });
  return created.doc;
}

const NEXT = { requested: ["approved", "rejected"], approved: ["received"], received: ["refunded"] };
export const nextReturnStatuses = (status) => NEXT[status] || [];

const COPY = {
  approved: ["Your return was approved", "Send the items back to us. We'll refund you once they arrive."],
  rejected: ["Your return wasn't approved", "We couldn't accept this return."],
  received: ["We received your return", "Your refund is next."],
};

export async function updateReturn({ returnId, status, staffNote, restock, by }) {
  const current = await Return.findById(returnId);
  if (!current) throw notFound("Return");
  if (!nextReturnStatuses(current.status).includes(status)) {
    throw new AppError(409, `A return that is ${current.status} can't be changed to ${status}.`, "RETURN");
  }

  // The return's own ID is the refund key, so a repeated click cannot refund twice.
  if (status === "refunded") {
    await refundPayment({ orderId: current.order, amount: current.refundAmount, reason: "Return", key: `return-${current._id}`, by });
  }

  const byHand = []; // items whose product got options after it was ordered, so it isn't known which one to stock
  const updated = await withTransaction(async (session) => {
    byHand.length = 0;
    const set = { status };
    if (staffNote !== undefined) set.staffNote = staffNote;
    if (status === "received" && restock) set.restocked = true;
    const doc = await Return.findOneAndUpdate({ _id: current._id, status: current.status }, { $set: set }, { session, returnDocument: "after" });
    if (!doc) throw new AppError(409, "Someone else just changed this return. Reload it and try again.", "CONFLICT");
    if (set.restocked) {
      for (const item of doc.items) {
        if (!item.variant && (await Product.exists({ _id: item.product, "variants.0": { $exists: true } }).session(session))) {
          byHand.push(item);
          continue;
        }
        await moveStock(session, { product: item.product, variant: item.variant, change: item.quantity, type: "return", order: doc.order, by });
      }
    }
    return doc;
  });

  for (const item of byHand) {
    await notifyStaff("inventory.adjust", { type: "stock", title: `Put back by hand: ${item.quantity} × ${item.name}`, body: "This product now has options, so choose which one under Inventory.", link: `/inventory` });
  }
  if (COPY[status]) {
    const [heading, line] = COPY[status];
    const order = await Order.findById(updated.order);
    await notifyUser(updated.user, { type: "return", title: `${heading}: ${order.orderNumber}`, body: updated.staffNote, link: `/account/orders/${order._id}` });
    emails.orderUpdate(order, heading, [line, ...(updated.staffNote ? [updated.staffNote] : [])]);
  }
  return updated;
}
