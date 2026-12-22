import mongoose from "mongoose";
import { addressFields } from "./User.js";
import { ORDER_STATUSES } from "../utils/orderStatus.js";

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true }, // null for guests
    email: { type: String, required: true, lowercase: true, trim: true, index: true },

    // Snapshots: later product edits never change a placed order.
    items: [
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
        name: { type: String, required: true },
        image: String,
        sku: { type: String, required: true },
        variant: { type: mongoose.Schema.Types.ObjectId, default: null },
        variantLabel: { type: String, default: "" },
        quantity: { type: Number, required: true, min: 1 },
        unitPrice: { type: Number, required: true, min: 0 },
      },
    ],

    shippingAddress: addressFields,

    // Integer minor units
    currency: { type: String, required: true },
    subtotal: { type: Number, required: true },
    discount: { type: Number, default: 0 },
    shippingFee: { type: Number, default: 0 },
    // How it is delivered, and the working days promised when it was ordered.
    deliveryMethod: { type: String, enum: ["standard", "express"], default: "standard" },
    deliveryDays: { min: Number, max: Number },
    tax: { type: Number, default: 0 },
    total: { type: Number, required: true },
    coupon: { type: String, default: null },

    status: { type: String, enum: ORDER_STATUSES, default: "pending" },
    paymentMethod: { type: String, enum: ["cod", "stripe"], required: true },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "partially_refunded", "refunded"],
      default: "pending",
    },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: "Payment" },

    tracking: { carrier: String, number: String, url: String },
    statusHistory: [{ _id: false, status: String, at: { type: Date, default: Date.now }, note: String }],
    deliveredAt: Date,
    note: { type: String, default: "", maxlength: 500 },

    // One checkout attempt can never create two orders.
    idempotencyKey: { type: String, required: true, unique: true, select: false },
    // Written by every return request so that two at once conflict instead of over-returning.
    returnRevision: { type: Number, default: 0, select: false },
  },
  { timestamps: true }
);

orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });

export default mongoose.model("Order", orderSchema);
