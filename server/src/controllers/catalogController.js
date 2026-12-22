import mongoose from "mongoose";
import Category from "../models/Category.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Review from "../models/Review.js";
import StockAlert from "../models/StockAlert.js";
import { getSettings, livePromo } from "../models/Settings.js";
import AppError, { notFound } from "../utils/AppError.js";
import { env, features } from "../config/env.js";
import { escapeRegex, minorDigits, pageMeta, paging } from "../utils/format.js";
import { notifyStaff } from "../services/notificationService.js";

const ON_SALE = { isActive: true, isArchived: false };
const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  "price-asc": { price: 1, _id: 1 },
  "price-desc": { price: -1, _id: 1 },
  popular: { soldCount: -1, _id: 1 },
  rating: { ratingAverage: -1, ratingCount: -1, _id: 1 },
};
export const CARD_FIELDS = "name slug price compareAtPrice images stock category ratingAverage ratingCount isFeatured createdAt soldCount variants.price";

/** Says that something sells well without telling visitors how many were sold. */
const BESTSELLER_FROM = 10;
// A product with options says so. When its options cost different amounts, it shows the lowest as "from".
export function toCard({ soldCount, variants, ...product }) {
  const card = { ...product, isBestseller: soldCount >= BESTSELLER_FROM };
  if (!variants?.length) return card;
  const prices = variants.map((v) => v.price ?? product.price);
  return { ...card, hasOptions: true, ...(Math.min(...prices) !== Math.max(...prices) && { priceFrom: Math.min(...prices) }) };
}

/** Whole-word search first; if that finds nothing, matches parts of words so that "lam" still finds lamps. */
export async function searchFilter(q, base = {}, partialFields = ["name", "sku", "variants.sku"]) {
  const words = { $text: { $search: q } };
  if (await Product.exists({ ...base, ...words })) return words;
  const pattern = new RegExp(escapeRegex(q), "i");
  return { $or: partialFields.map((field) => ({ [field]: pattern })) };
}

export async function listProducts(req, res) {
  const { ids, q, category, minPrice, maxPrice, inStock, onSale, featured, bestselling, minRating, sort = "newest", ...rest } = req.valid.query;
  const p = paging({ limit: ids?.length || 12, ...rest });
  const filter = { ...ON_SALE };
  if (ids) filter._id = { $in: ids };

  if (category) {
    const found = await Category.findOne({ slug: category, isActive: true }).lean();
    if (!found) throw notFound("Category");
    const children = await Category.find({ parent: found._id, isActive: true }).distinct("_id");
    filter.category = { $in: [found._id, ...children] };
  }
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = { ...(minPrice !== undefined && { $gte: minPrice }), ...(maxPrice !== undefined && { $lte: maxPrice }) };
  }
  if (inStock) filter.stock = { $gt: 0 };
  if (onSale) filter.$expr = { $gt: ["$compareAtPrice", "$price"] };
  if (featured) filter.isFeatured = true;
  if (minRating) filter.ratingAverage = { $gte: minRating };
  if (bestselling) filter.soldCount = { $gte: 1 }; // only things people have really bought
  if (q) Object.assign(filter, await searchFilter(q, ON_SALE, ["name"]));

  const [products, total] = await Promise.all([
    Product.find(filter).select(ids ? `${CARD_FIELDS} specs` : CARD_FIELDS).sort(SORTS[sort]).skip(p.skip).limit(p.limit).populate("category", "name slug color").lean(),
    Product.countDocuments(filter),
  ]);
  res.json({ success: true, products: products.map(toCard), ...pageMeta(p, total) });
}

/** Accepts either the ID or the readable slug. */
export async function getProduct(req, res) {
  const { key } = req.valid.params;
  const match = /^[a-f\d]{24}$/i.test(key) ? { _id: key } : { slug: key };
  const product = await Product.findOne({ ...match, ...ON_SALE }).select("-isArchived -lowStockThreshold").populate("category", "name slug color").lean();
  if (!product) throw notFound("Product");
  const [reviews, related] = await Promise.all([
    Review.find({ product: product._id, isHidden: false }).select("authorName rating comment createdAt").sort({ createdAt: -1 }).limit(20).lean(),
    Product.find({ ...ON_SALE, category: product.category?._id, _id: { $ne: product._id } }).select(CARD_FIELDS).sort({ soldCount: -1 }).limit(4).populate("category", "name slug color").lean(),
  ]);
  res.json({ success: true, product: { ...toCard(product), variants: product.variants || [] }, reviews, related: related.map(toCard) });
}

export async function listCategories(req, res) {
  const categories = await Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
  res.json({ success: true, categories });
}

export async function updateRating(productId) {
  const [stats] = await Review.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(String(productId)), isHidden: false } },
    { $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);
  await Product.updateOne({ _id: productId }, { $set: { ratingAverage: stats ? Math.round(stats.average * 10) / 10 : 0, ratingCount: stats?.count || 0 } });
}

export async function submitReview(req, res) {
  const product = req.valid.params.id;
  const bought = await Order.exists({ user: req.user._id, status: "delivered", "items.product": product });
  if (!bought) throw new AppError(403, "You can review a product once your order of it is delivered.", "NOT_PURCHASED");
  await Review.findOneAndUpdate(
    { product, user: req.user._id },
    { $set: { ...req.valid.body, authorName: req.user.name } },
    { upsert: true, runValidators: true }
  );
  await updateRating(product);
  res.status(201).json({ success: true, message: "Your review is published." });
}

/** One email when a sold-out product is back. Asking twice changes nothing. */
export async function requestStockAlert(req, res) {
  const email = req.user?.email || req.valid.body.email;
  if (!email) throw new AppError(422, "Enter your email address.", "VALIDATION", [{ field: "email", message: "Enter your email address." }]);
  const product = await Product.findOne({ _id: req.valid.params.id, ...ON_SALE }).select("name stock").lean();
  if (!product) throw notFound("Product");
  if (product.stock > 0) throw new AppError(409, "Good news: it's back already. Reload the page to order it.", "IN_STOCK");
  await StockAlert.updateOne({ product: product._id, email }, { $setOnInsert: { user: req.user?._id || null } }, { upsert: true });
  res.status(201).json({ success: true, message: `We'll email ${email} as soon as it's back.` });
}

export async function publicSettings(req, res) {
  const s = await getSettings();
  res.json({
    success: true,
    settings: {
      storeName: s.storeName,
      supportEmail: s.supportEmail,
      announcement: s.announcement,
      promo: livePromo(s.promo),
      shippingFee: s.shippingFee,
      freeShippingThreshold: s.freeShippingThreshold,
      standardMinDays: s.standardMinDays,
      standardMaxDays: s.standardMaxDays,
      expressEnabled: s.expressEnabled,
      expressFee: s.expressFee,
      expressMinDays: s.expressMinDays,
      expressMaxDays: s.expressMaxDays,
      returnWindowDays: s.returnWindowDays,
      currency: env.currency,
      currencyDigits: minorDigits(env.currency),
      codEnabled: s.codEnabled,
      cardEnabled: features.stripe,
      googleEnabled: features.google,
      emailEnabled: features.email,
    },
  });
}

export async function contact(req, res) {
  const { name, email, message } = req.valid.body;
  await notifyStaff("customers.read", { type: "contact", title: `Message from ${name}`, body: `${email}\n\n${message}` });
  res.status(201).json({ success: true, message: "Your message is sent. We'll reply by email." });
}
