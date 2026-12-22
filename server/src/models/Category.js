import mongoose from "mongoose";

export const CATEGORY_COLORS = ["rose", "glass", "marigold", "sky", "lilac"];

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    slug: { type: String, required: true, unique: true },
    description: { type: String, default: "", maxlength: 300 },
    parent: { type: mongoose.Schema.Types.ObjectId, ref: "Category", default: null },
    color: { type: String, enum: CATEGORY_COLORS, default: "glass" },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export default mongoose.model("Category", categorySchema);
