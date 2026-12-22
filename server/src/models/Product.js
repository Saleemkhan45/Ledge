import mongoose from "mongoose";

const minorUnits = { validator: Number.isInteger, message: "Must be a whole number of minor currency units" };

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true },
    description: { type: String, required: true, maxlength: 5000 },
    price: { type: Number, required: true, min: 0, validate: minorUnits },
    compareAtPrice: { type: Number, default: null, min: 0 },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: "Category", required: true },
    images: [{ _id: false, url: String, publicId: String, alt: { type: String, default: "" } }],

    specs: [{ _id: false, label: { type: String, required: true, maxlength: 40 }, value: { type: String, required: true, maxlength: 160 } }],

    // Changed only through inventoryService, which records a movement for every change.
    stock: { type: Number, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },

    soldCount: { type: Number, default: 0 },
    ratingAverage: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    // "Deleting" archives, so old orders, returns and stock history keep a valid reference.
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

productSchema.index({ name: "text", description: "text" }, { weights: { name: 5, description: 1 } });
productSchema.index({ isArchived: 1, isActive: 1, category: 1 });
productSchema.index({ price: 1 });
productSchema.index({ createdAt: -1 });

export default mongoose.model("Product", productSchema);
