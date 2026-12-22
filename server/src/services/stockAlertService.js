import Product from "../models/Product.js";
import StockAlert from "../models/StockAlert.js";
import { emails } from "./emailService.js";
import { notifyUser } from "./notificationService.js";
import { inBackground } from "../utils/background.js";

/**
 * Emails everyone who waits for a product that is in stock again. It looks at the stock itself, so it doesn't matter
 * whether that came from a delivery, a return or a cancelled order. Each request is claimed before its email is sent,
 * so two runs at once can't write to the same person twice.
 */
export async function sendStockAlerts() {
  const waiting = await StockAlert.distinct("product");
  if (!waiting.length) return 0;
  const products = await Product.find({ _id: { $in: waiting }, stock: { $gt: 0 }, isActive: true, isArchived: false }).select("name slug price").lean();
  let sent = 0;
  for (const product of products) {
    let alert;
    while ((alert = await StockAlert.findOneAndDelete({ product: product._id }).lean())) {
      if (!(await emails.backInStock(alert.email, product))) {
        // The mail server is having a problem: keep the request and leave the rest for the next run.
        const { _id, __v, ...request } = alert;
        await StockAlert.updateOne({ product: alert.product, email: alert.email }, { $setOnInsert: request }, { upsert: true, timestamps: false });
        break;
      }
      sent += 1;
      await notifyUser(alert.user, { type: "stock", title: `${product.name} is back in stock`, link: `/products/${product.slug}` });
    }
  }
  return sent;
}

/** For after a request: the answer doesn't wait for the emails. */
export const sendStockAlertsSoon = () =>
  inBackground(sendStockAlerts().catch((error) => console.error(JSON.stringify({ level: "error", message: "Stock alerts failed", reason: error.message }))));
