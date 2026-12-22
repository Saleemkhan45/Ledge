import mongoose from "mongoose";

const returnSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    items: [
      {
        _id: false,
        orderItem: { type: mongoose.Schema.Types.ObjectId, required: true },
        product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
        variant: { type: mongoose.Schema.Types.ObjectId, default: null },
        name: String, // with the option, such as "Desk lamp (Brass)"
        quantity: { type: Number, required: true, min: 1 },
      },
    ],
    reason: { type: String, enum: ["damaged", "wrong_item", "not_as_described", "changed_mind", "other"], required: true },
    details: { type: String, default: "", maxlength: 1000 },
    refundAmount: { type: Number, required: true },
    status: { type: String, enum: ["requested", "approved", "rejected", "received", "refunded"], default: "requested", index: true },
    staffNote: { type: String, default: "", maxlength: 500 },
    restocked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model("Return", returnSchema);
