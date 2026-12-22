import mongoose from "mongoose";

export const SALE_SCOPES = ["all", "categories", "products"];

/**
 * A price cut that starts and stops by itself, such as "20% off lighting this weekend".
 * Product prices in the database never change: the sale price is worked out whenever a price is read.
 */
const saleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    percentOff: { type: Number, required: true, min: 1, max: 90 },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    appliesTo: { type: String, enum: SALE_SCOPES, default: "all" },
    categories: [{ type: mongoose.Schema.Types.ObjectId, ref: "Category" }],
    products: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

saleSchema.index({ isActive: 1, startsAt: 1, endsAt: 1 });

export default mongoose.model("Sale", saleSchema);
