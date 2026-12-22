import Category from "../models/Category.js";
import Sale from "../models/Sale.js";
import { env } from "../config/env.js";
import { minorDigits } from "../utils/format.js";

// Sale prices are rounded to whole rupees (or dollars, or whatever the currency's main unit is).
const UNIT = 10 ** minorDigits(env.currency);

/** The price after a percentage off, rounded to the nearest whole unit, never more than it was. */
export const salePrice = (price, percentOff) => Math.min(price, Math.max(UNIT, Math.round((price * (100 - percentOff)) / 100 / UNIT) * UNIT));

/**
 * The sales running right now, biggest cut first. A category sale covers its sub-categories too.
 * When two sales cover the same product, the bigger cut wins; they never add up.
 */
export async function liveSales(now = new Date()) {
  const sales = await Sale.find({ isActive: true, startsAt: { $lte: now }, endsAt: { $gt: now } }).sort({ percentOff: -1, _id: 1 }).lean();
  const parents = sales.flatMap((s) => (s.appliesTo === "categories" ? s.categories : []));
  const children = parents.length ? await Category.find({ parent: { $in: parents } }).select("parent").lean() : [];
  return sales.map((s) => {
    const own = s.appliesTo === "categories" ? s.categories : s.appliesTo === "products" ? s.products : [];
    const ids = s.appliesTo === "categories" ? [...own, ...children.filter((c) => own.some((p) => String(p) === String(c.parent))).map((c) => c._id)] : own;
    return { id: s._id, name: s.name, percentOff: s.percentOff, endsAt: s.endsAt, appliesTo: s.appliesTo, ids, keys: new Set(ids.map(String)) };
  });
}

/** The sale that covers this product, if any. */
export function saleFor(sales, product) {
  const category = String(product.category?._id ?? product.category);
  return sales.find((s) => s.appliesTo === "all" || s.keys.has(s.appliesTo === "categories" ? category : String(product._id))) || null;
}

/**
 * The product as it is sold right now. Its regular price becomes the "was" price,
 * and options with a price of their own are cut by the same percentage.
 */
export function withSale(product, sales) {
  const sale = saleFor(sales, product);
  if (!sale || !product.price) return product;
  const regular = product.price;
  return {
    ...product,
    price: salePrice(regular, sale.percentOff),
    compareAtPrice: Math.max(product.compareAtPrice || 0, regular),
    sale: { name: sale.name, percentOff: sale.percentOff, endsAt: sale.endsAt },
    ...(product.variants && {
      variants: product.variants.map((v) => (v.price == null ? v : { ...v, price: salePrice(v.price, sale.percentOff), compareAtPrice: v.price })),
    }),
  };
}

/**
 * The same price as a database expression, so that price filters, price sorting and "on sale"
 * see what customers see. Mirrors salePrice exactly (Math.round is floor(x + 0.5) for these amounts).
 */
export function livePriceExpression(sales) {
  if (!sales.length) return "$price";
  const cut = (percentOff) => ({
    $min: ["$price", { $max: [UNIT, { $multiply: [{ $floor: { $add: [{ $divide: [{ $multiply: ["$price", 100 - percentOff] }, 100 * UNIT] }, 0.5] } }, UNIT] }] }],
  });
  const covers = (s) => (s.appliesTo === "all" ? true : { $in: [s.appliesTo === "categories" ? "$category" : "$_id", s.ids] });
  // MongoDB's $switch needs a key named "then"; this object is never awaited.
  // oxlint-disable-next-line unicorn/no-thenable
  return { $switch: { branches: sales.map((s) => ({ case: covers(s), then: cut(s.percentOff) })), default: "$price" } };
}
