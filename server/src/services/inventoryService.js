import Product, { variantLabel } from "../models/Product.js";
import InventoryMovement from "../models/InventoryMovement.js";
import AppError from "../utils/AppError.js";

/**
 * The only place stock changes. The condition and the change are one atomic update,
 * so two customers can never both buy the last item. Must run inside a transaction.
 */
export async function moveStock(session, { product, variant = null, change, type, order, by, note, onlyIfOnSale = false }) {
  const filter = { _id: product };
  const update = { $inc: { stock: change } };
  if (variant) {
    // The variant's stock and the product's total move together.
    filter.variants = { $elemMatch: { _id: variant, ...(change < 0 && { stock: { $gte: -change } }) } };
    update.$inc["variants.$.stock"] = change;
  } else {
    filter["variants.0"] = { $exists: false }; // a product with options is only ever stocked and sold by variant
    if (change < 0) filter.stock = { $gte: -change };
  }
  if (onlyIfOnSale) Object.assign(filter, { isActive: true, isArchived: false });
  if (type === "sale" || type === "cancellation") update.$inc.soldCount = -change;

  const updated = await Product.findOneAndUpdate(filter, update, { session, returnDocument: "after" });
  if (!updated) throw new AppError(409, "There isn't enough stock for this change.", "OUT_OF_STOCK", [{ product: String(product), variant: variant && String(variant) }]);

  const chosen = variant ? updated.variants.id(variant) : null;
  await InventoryMovement.create(
    [{ product, variant, variantLabel: variantLabel(chosen), type, change, stockAfter: chosen ? chosen.stock : updated.stock, order, by, note }],
    { session }
  );
  return updated;
}
