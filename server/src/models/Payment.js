import mongoose from "mongoose";

/** Card numbers and CVVs are never sent to this API; the provider's own page collects them. */
const paymentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, unique: true },
    provider: { type: String, enum: ["cod", "stripe"], required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "partially_refunded", "refunded"],
      default: "pending",
    },
    checkoutSessionId: String,
    transactionId: String,
    paidAt: { type: Date, index: true },
    refundedAmount: { type: Number, default: 0 },
    refunds: [
      {
        key: { type: String, required: true },
        amount: { type: Number, required: true },
        reason: { type: String, default: "" },
        status: { type: String, enum: ["pending", "completed"], default: "pending" },
        providerRefundId: String,
        by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

paymentSchema.index({ transactionId: 1 }, { unique: true, partialFilterExpression: { transactionId: { $type: "string" } } });
paymentSchema.index({ provider: 1, status: 1, createdAt: 1 });

export default mongoose.model("Payment", paymentSchema);
