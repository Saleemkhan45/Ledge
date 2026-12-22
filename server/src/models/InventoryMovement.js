import mongoose from "mongoose";

const inventoryMovementSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    variant: { type: mongoose.Schema.Types.ObjectId, default: null },
    variantLabel: { type: String, default: "" }, // "Oak / Large", as it was called then
    type: { type: String, enum: ["initial", "restock", "correction", "damage", "sale", "cancellation", "return"], required: true },
    change: { type: Number, required: true },
    stockAfter: { type: Number, required: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order" },
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    note: { type: String, default: "", maxlength: 300 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

inventoryMovementSchema.index({ product: 1, createdAt: -1 });
inventoryMovementSchema.index({ createdAt: -1 });

export default mongoose.model("InventoryMovement", inventoryMovementSchema);
