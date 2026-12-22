import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import AppError from "../utils/AppError.js";
import { withTransaction } from "../config/db.js";
import { money } from "../utils/format.js";
import { createRefund } from "./stripeService.js";
import { notifyUser } from "./notificationService.js";
import { emails } from "./emailService.js";

/**
 * Refunds part or all of a payment. The amount is reserved before the provider is called, so refunds
 * running at the same time can never add up to more than was paid. Repeating a call with the same key
 * finishes the same refund and never makes a second one.
 */
export async function refundPayment({ orderId, amount, reason = "", key, by }) {
  let payment = await Payment.findOneAndUpdate(
    {
      order: orderId,
      status: { $in: ["paid", "partially_refunded"] },
      "refunds.key": { $ne: key },
      $expr: { $lte: [{ $add: ["$refundedAmount", amount] }, "$amount"] },
    },
    { $inc: { refundedAmount: amount }, $push: { refunds: { key, amount, reason, by } } },
    { returnDocument: "after" }
  );

  if (!payment) {
    payment = await Payment.findOne({ order: orderId });
    const earlier = payment?.refunds.find((r) => r.key === key);
    if (!earlier) {
      const left = payment ? payment.amount - payment.refundedAmount : 0;
      const refundable = payment && ["paid", "partially_refunded"].includes(payment.status);
      throw new AppError(409, refundable ? `At most ${money(left, payment.currency)} can still be refunded.` : "This order has no payment to refund.", "REFUND");
    }
    if (earlier.amount !== amount) throw new AppError(409, "This refund was already started with another amount.", "REFUND");
    if (earlier.status === "completed") return payment;
  }

  let providerRefundId;
  if (payment.provider === "stripe") {
    try {
      const refund = await createRefund(payment, amount, key);
      providerRefundId = refund.id;
    } catch (error) {
      const refused = error?.statusCode >= 400 && error.statusCode < 500 && error.statusCode !== 409 && error.statusCode !== 429;
      if (refused || error instanceof AppError) {
        await Payment.updateOne(
          { _id: payment._id, refunds: { $elemMatch: { key, status: "pending" } } },
          { $inc: { refundedAmount: -amount }, $pull: { refunds: { key } } }
        );
        throw error instanceof AppError ? error : new AppError(502, `Stripe refused the refund: ${error.message}`, "PAYMENT_PROVIDER");
      }
      // Unknown outcome: keep the reservation. A retry with the same key gets Stripe's real answer.
      throw new AppError(502, "Stripe didn't answer, so the refund may or may not have gone through. Try again to finish it.", "PAYMENT_PROVIDER");
    }
  }

  const done = await withTransaction(async (session) => {
    const doc = await Payment.findOneAndUpdate(
      { _id: payment._id, refunds: { $elemMatch: { key, status: "pending" } } },
      { $set: { "refunds.$.status": "completed", "refunds.$.providerRefundId": providerRefundId } },
      { session, returnDocument: "after" }
    );
    if (!doc) return null;
    await syncStatus(doc, session);
    return doc;
  });
  if (!done) return Payment.findById(payment._id);

  const order = await Order.findById(orderId);
  const text = `${money(amount, payment.currency)} was refunded`;
  await notifyUser(order.user, { type: "payment", title: `${text} for order ${order.orderNumber}`, link: `/account/orders/${order._id}` });
  emails.orderUpdate(order, text, [
    payment.provider === "stripe" ? "The money goes back to the card you paid with, usually within 5 to 10 days." : "Our team will return the money the way it was agreed with you.",
  ]);
  return done;
}

async function syncStatus(payment, session) {
  const status = payment.refundedAmount >= payment.amount ? "refunded" : "partially_refunded";
  payment.status = status;
  await payment.save({ session });
  await Order.updateOne({ _id: payment.order }, { $set: { paymentStatus: status } }, { session });
}

/** Takes over refunds made directly in the Stripe dashboard. Ours are already counted, so they add nothing here. */
export async function syncProviderRefunds({ transactionId, totalRefunded }) {
  await withTransaction(async (session) => {
    const payment = await Payment.findOne({ transactionId }).session(session);
    if (!payment) return;
    const extra = Math.min(totalRefunded, payment.amount) - payment.refundedAmount;
    if (extra <= 0) return;
    payment.refundedAmount += extra;
    payment.refunds.push({ key: `provider-${totalRefunded}`, amount: extra, reason: "Refunded in Stripe", status: "completed" });
    await syncStatus(payment, session);
  });
}
