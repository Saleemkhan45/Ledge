import Product from "../models/Product.js";
import InventoryMovement from "../models/InventoryMovement.js";
import AppError from "../utils/AppError.js";

/**
 * The only place stock changes. The condition and the change are one atomic update,
 * so two customers can never both buy the last item. Must run inside a transaction.
 */
export async function moveStock(session, { product, change, type, order, by, note, onlyIfOnSale = false }) {
  const filter = { _id: product };
  if (change < 0) filter.stock = { $gte: -change };
  if (onlyIfOnSale) Object.assign(filter, { isActive: true, isArchived: false });

  const update = { $inc: { stock: change } };
  if (type === "sale" || type === "cancellation") update.$inc.soldCount = -change;

  const updated = await Product.findOneAndUpdate(filter, update, { session, returnDocument: "after" });
  if (!updated) throw new AppError(409, "There isn't enough stock for this change.", "OUT_OF_STOCK", [{ product: String(product) }]);

  await InventoryMovement.create([{ product, type, change, stockAfter: updated.stock, order, by, note }], { session });
  return updated;
}
