import mongoose from "mongoose";

/** Someone who wants one email when a sold-out product is back. Deleted as soon as that email is sent. */
const stockAlertSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

stockAlertSchema.index({ product: 1, email: 1 }, { unique: true });
stockAlertSchema.index({ email: 1 });
// Retention: requests that were never answered are removed after a year.
stockAlertSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

export default mongoose.model("StockAlert", stockAlertSchema);
