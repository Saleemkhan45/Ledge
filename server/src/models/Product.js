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

    // Up to two choices, such as Colour and Size. Each combination on sale is a variant with its own SKU and stock,
    // and its own price if it differs. With variants, `stock` is their total and only variants are sold.
    options: [{ _id: false, name: { type: String, required: true, maxlength: 20 }, values: [{ type: String, maxlength: 30 }] }],
    variants: [
      {
        values: [{ type: String, maxlength: 30 }], // one per option, in the same order
        sku: { type: String, required: true, uppercase: true, trim: true },
        price: { type: Number, default: null, min: 0 }, // null: the product's price
        stock: { type: Number, default: 0, min: 0 }, // changed only through inventoryService
        image: { type: Number, default: null, min: 0 }, // which of the product's pictures shows it
      },
    ],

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
productSchema.index({ "variants.sku": 1 });

/** "Oak / Large" */
export const variantLabel = (variant) => variant?.values?.join(" / ") || "";

export default mongoose.model("Product", productSchema);
