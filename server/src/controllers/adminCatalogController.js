import Category from "../models/Category.js";
import Coupon from "../models/Coupon.js";
import InventoryMovement from "../models/InventoryMovement.js";
import Order from "../models/Order.js";
import Product, { variantLabel } from "../models/Product.js";
import { CANCELLABLE } from "../utils/orderStatus.js";
import Review from "../models/Review.js";
import Sale from "../models/Sale.js";
import AppError, { notFound } from "../utils/AppError.js";
import { withTransaction } from "../config/db.js";
import { pageMeta, paging, slugify } from "../utils/format.js";
import { audit, diff } from "../services/auditService.js";
import { removeImages, storeImages } from "../services/imageService.js";
import { moveStock } from "../services/inventoryService.js";
import { sendStockAlertsSoon } from "../services/stockAlertService.js";
import { searchFilter, updateRating } from "./catalogController.js";

const invalid = (field, message) => new AppError(422, message, "VALIDATION", [{ field, message }]);

async function freeSlug(Model, wanted, ownId = null) {
  const base = slugify(wanted) || "item";
  for (let n = 1; ; n += 1) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await Model.exists({ slug, _id: { $ne: ownId } }))) return slug;
  }
}

// --- Products ---

export async function listProducts(req, res) {
  const { q, category, status, stock, ...rest } = req.valid.query;
  const p = paging(rest);
  const filter = { isArchived: status === "archived" };
  if (status === "published") filter.isActive = true;
  if (status === "draft") filter.isActive = false;
  if (category) filter.category = category;
  if (stock === "out") filter.stock = 0;
  if (stock === "low") filter.$expr = { $lte: ["$stock", "$lowStockThreshold"] };
  if (q) Object.assign(filter, await searchFilter(q));
  const [products, total] = await Promise.all([
    Product.find(filter).sort({ createdAt: -1, _id: -1 }).skip(p.skip).limit(p.limit).populate("category", "name color").lean(),
    Product.countDocuments(filter),
  ]);
  res.json({ success: true, products, ...pageMeta(p, total) });
}

export async function getProduct(req, res) {
  const product = await Product.findById(req.valid.params.id).lean();
  if (!product) throw notFound("Product");
  res.json({ success: true, product });
}

async function checkProduct(data, current = {}) {
  if (data.category && !(await Category.exists({ _id: data.category }))) throw invalid("category", "Choose an existing category.");
  const price = data.price ?? current.price;
  const compareAt = data.compareAtPrice === undefined ? current.compareAtPrice : data.compareAtPrice;
  if (compareAt && compareAt <= price) throw invalid("compareAtPrice", "The compare-at price must be higher than the price.");
}

const sameText = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Checks options and their combinations, and returns the combinations to save. Existing ones keep their stock,
 * which only inventoryService changes; new ones start at 0.
 */
async function checkOptions(data, current = null) {
  if (data.options === undefined && data.variants === undefined) return;
  if (data.options === undefined || data.variants === undefined) throw invalid("options", "Send the options and their combinations together.");
  const { options, variants } = data;
  if (options.length && !variants.length) throw invalid("variants", "Add at least one combination, or remove the options.");
  if (!options.length && variants.length) throw invalid("options", "Combinations need options.");

  options.forEach((option, i) => {
    if (options.some((other, j) => j < i && sameText(other.name, option.name))) throw invalid(`options[${i}].name`, `There are two options called ${option.name}.`);
    const twice = option.values.find((v, j) => option.values.findIndex((w) => sameText(v, w)) !== j);
    if (twice) throw invalid(`options[${i}].values`, `${option.name} has ${twice} twice.`);
  });

  const images = data.images ?? current?.images ?? [];
  const seen = new Set();
  const skus = variants.map((v) => v.sku.toUpperCase());
  variants.forEach((variant, i) => {
    if (variant.values.length !== options.length || variant.values.some((v, j) => !options[j].values.includes(v))) {
      throw invalid(`variants[${i}].values`, `Combination ${i + 1} doesn't match the options.`);
    }
    const key = variant.values.join("\u0000");
    if (seen.has(key)) throw invalid(`variants[${i}].values`, `${variantLabel(variant)} is listed twice.`);
    seen.add(key);
    if (skus.indexOf(skus[i]) !== i) throw invalid(`variants[${i}].sku`, `Two combinations use the SKU ${skus[i]}.`);
    if (variant.image != null && variant.image >= images.length) throw invalid(`variants[${i}].image`, `${variantLabel(variant)} points to a picture that isn't there.`);
  });
  const ownSku = (data.sku ?? current?.sku ?? "").toUpperCase();
  if (skus.includes(ownSku)) throw invalid("variants", `${ownSku} is already the product's own SKU.`);
  const taken = skus.length && (await Product.findOne({ _id: { $ne: current?._id }, $or: [{ sku: { $in: skus } }, { "variants.sku": { $in: skus } }] }).select("name").lean());
  if (taken) throw invalid("variants", `One of these SKUs is already used by ${taken.name}.`);

  if (!current) return variants.map(({ _id, stock: _stock, ...v }) => v);

  const kept = new Map(current.variants.map((v) => [String(v._id), v]));
  const next = variants.map(({ _id, stock: _stock, ...v }) => (_id && kept.has(_id) ? { ...v, _id, stock: kept.get(_id).stock } : { ...v, stock: 0 }));
  const removed = current.variants.filter((v) => !next.some((n) => String(n._id) === String(v._id)));
  const stocked = removed.find((v) => v.stock > 0);
  if (stocked) throw invalid("variants", `${variantLabel(stocked)} still has ${stocked.stock} in stock. Remove that stock under Inventory before deleting it.`);
  const open = { status: { $in: CANCELLABLE } };
  if (removed.length && (await Order.exists({ ...open, items: { $elemMatch: { product: current._id, variant: { $in: removed.map((v) => v._id) } } } }))) {
    throw invalid("variants", "An open order has one of the combinations you removed. Keep it until that order is delivered or cancelled.");
  }
  if (!current.variants.length && next.length) {
    if (current.stock > 0) throw invalid("options", `This product has ${current.stock} in stock without options. Set its stock to 0 under Inventory first, then add options and stock each one.`);
    if (await Order.exists({ ...open, items: { $elemMatch: { product: current._id, variant: null } } })) {
      throw invalid("options", "An open order has this product without options. Add options once that order is delivered or cancelled.");
    }
  }
  return next;
}

export async function createProduct(req, res) {
  const { stock = 0, slug, ...data } = req.valid.body;
  await checkProduct(data);
  const starting = (data.variants || []).map((v) => v.stock || 0);
  if (data.options !== undefined || data.variants !== undefined) data.variants = await checkOptions(data);
  data.slug = await freeSlug(Product, slug || data.name);

  const product = await withTransaction(async (session) => {
    let [created] = await Product.create([data], { session });
    if (created.variants.length) {
      for (const [i, variant] of created.variants.entries()) {
        if (starting[i]) created = await moveStock(session, { product: created._id, variant: variant._id, change: starting[i], type: "initial", by: req.user._id });
      }
      return created;
    }
    if (!stock) return created;
    return moveStock(session, { product: created._id, change: stock, type: "initial", by: req.user._id });
  });
  await audit(req, "product.create", { entity: "Product", entityId: product._id, summary: product.name });
  res.status(201).json({ success: true, product });
}

const AUDITED = ["name", "slug", "price", "compareAtPrice", "sku", "category", "isActive", "isFeatured", "lowStockThreshold", "options"];

export async function updateProduct(req, res) {
  const found = await Product.findById(req.valid.params.id).lean();
  if (!found) throw notFound("Product");
  const { slug, ...data } = req.valid.body;
  await checkProduct(data, found);
  if (slug && slug !== found.slug) data.slug = await freeSlug(Product, slug, found._id);

  let before;
  // In a transaction, so combinations are saved with the stock they have at that moment; a sale at the same time makes it retry.
  const product = await withTransaction(async (session) => {
    const doc = await Product.findById(found._id).session(session);
    before = doc.toObject();
    const changes = { ...data };
    if (changes.options !== undefined || changes.variants !== undefined) changes.variants = await checkOptions(changes, before);
    doc.set(changes);
    await doc.save({ session }); // writes only changed fields
    return doc;
  });

  if (data.images) {
    const kept = new Set(product.images.map((i) => i.publicId));
    removeImages(before.images.map((i) => i.publicId).filter((publicId) => publicId && !kept.has(publicId)));
  }
  await audit(req, "product.update", {
    entity: "Product",
    entityId: product._id,
    summary: product.name,
    changes: diff(before, product.toObject(), AUDITED),
  });
  res.json({ success: true, product });
}

export async function setArchived(req, res) {
  const isArchived = req.method === "DELETE";
  const product = await Product.findByIdAndUpdate(req.valid.params.id, { $set: { isArchived, isActive: false } }, { returnDocument: "after" });
  if (!product) throw notFound("Product");
  await audit(req, isArchived ? "product.archive" : "product.restore", { entity: "Product", entityId: product._id, summary: product.name });
  res.json({ success: true, product });
}

export async function uploadProductImages(req, res) {
  res.status(201).json({ success: true, images: await storeImages(req.files) });
}

// --- Categories ---

export async function listCategories(req, res) {
  const [categories, counts] = await Promise.all([
    Category.find().sort({ sortOrder: 1, name: 1 }).lean(),
    Product.aggregate([{ $match: { isArchived: false } }, { $group: { _id: "$category", count: { $sum: 1 } } }]),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.count]));
  res.json({ success: true, categories: categories.map((c) => ({ ...c, productCount: byId.get(String(c._id)) || 0 })) });
}

async function checkParent(parent, ownId = null) {
  if (!parent) return;
  if (String(parent) === String(ownId)) throw invalid("parent", "A category can't be its own parent.");
  const found = await Category.findById(parent).lean();
  if (!found) throw invalid("parent", "Choose an existing parent category.");
  if (found.parent) throw invalid("parent", "Categories can be nested one level deep.");
  if (ownId && (await Category.exists({ parent: ownId }))) throw invalid("parent", "This category has subcategories, so it can't be placed under another one.");
}

export async function createCategory(req, res) {
  const data = req.valid.body;
  await checkParent(data.parent);
  const category = await Category.create({ ...data, slug: await freeSlug(Category, data.name) });
  await audit(req, "category.create", { entity: "Category", entityId: category._id, summary: category.name });
  res.status(201).json({ success: true, category });
}

export async function updateCategory(req, res) {
  const category = await Category.findById(req.valid.params.id);
  if (!category) throw notFound("Category");
  await checkParent(req.valid.body.parent, category._id);
  const before = category.toObject();
  category.set(req.valid.body);
  await category.save();
  await audit(req, "category.update", {
    entity: "Category",
    entityId: category._id,
    summary: category.name,
    changes: diff(before, category.toObject(), ["name", "description", "parent", "color", "sortOrder", "isActive"]),
  });
  res.json({ success: true, category });
}

export async function deleteCategory(req, res) {
  const { id } = req.valid.params;
  if (await Product.exists({ category: id })) throw new AppError(409, "This category still has products, including archived ones. Move them first, or hide the category.", "IN_USE");
  if (await Category.exists({ parent: id })) throw new AppError(409, "This category still has subcategories. Move or delete them first.", "IN_USE");
  const category = await Category.findByIdAndDelete(id);
  if (!category) throw notFound("Category");
  await audit(req, "category.delete", { entity: "Category", entityId: id, summary: category.name });
  res.json({ success: true });
}

// --- Inventory ---

export async function adjustStock(req, res) {
  const { change, type, note, variant } = req.valid.body;
  if (type === "damage" && change > 0) throw invalid("change", "Damaged stock is removed, so enter a negative number.");
  if (type === "restock" && change < 0) throw invalid("change", "A delivery adds stock, so enter a positive number.");
  const found = await Product.findById(req.valid.params.id).select("variants").lean();
  if (!found) throw notFound("Product");
  if (found.variants.length && !found.variants.some((v) => String(v._id) === variant)) throw invalid("variant", "Choose which option the change is for.");
  if (!found.variants.length && variant) throw invalid("variant", "This product has no options.");
  const product = await withTransaction((session) => moveStock(session, { product: found._id, variant, change, type, note, by: req.user._id }));
  const label = variantLabel(variant && product.variants.id(variant));
  await audit(req, "inventory.adjust", {
    entity: "Product",
    entityId: product._id,
    summary: `${product.name}${label ? ` (${label})` : ""}: ${change > 0 ? "+" : ""}${change} (${type})`,
  });
  if (change > 0) sendStockAlertsSoon();
  res.json({ success: true, stock: product.stock, variants: product.variants });
}

export async function listMovements(req, res) {
  const { product, ...rest } = req.valid.query;
  const p = paging(rest);
  const filter = product ? { product } : {};
  const [movements, total] = await Promise.all([
    InventoryMovement.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(p.skip)
      .limit(p.limit)
      .populate("product", "name sku")
      .populate("order", "orderNumber")
      .populate("by", "name")
      .lean(),
    InventoryMovement.countDocuments(filter),
  ]);
  res.json({ success: true, movements, ...pageMeta(p, total) });
}

// --- Coupons ---

export async function listCoupons(req, res) {
  res.json({ success: true, coupons: await Coupon.find().sort({ createdAt: -1 }).limit(200).lean() });
}

function checkCoupon({ type, value, startsAt, expiresAt }) {
  if (type === "percent" && value > 100) throw invalid("value", "A percentage can't be more than 100.");
  if (startsAt && expiresAt && expiresAt <= startsAt) throw invalid("expiresAt", "The end date must be after the start date.");
}

export async function createCoupon(req, res) {
  checkCoupon(req.valid.body);
  const coupon = await Coupon.create(req.valid.body);
  await audit(req, "coupon.create", { entity: "Coupon", entityId: coupon._id, summary: coupon.code });
  res.status(201).json({ success: true, coupon });
}

export async function updateCoupon(req, res) {
  const coupon = await Coupon.findById(req.valid.params.id);
  if (!coupon) throw notFound("Coupon");
  const before = coupon.toObject();
  coupon.set(req.valid.body);
  checkCoupon(coupon);
  await coupon.save();
  const changes = diff(before, coupon.toObject(), Object.keys(req.valid.body));
  if (changes.value && !changes.type && coupon.type === "fixed") {
    changes.amount = changes.value; // money, where a percent coupon's value is a plain number
    delete changes.value;
  }
  await audit(req, "coupon.update", {
    entity: "Coupon",
    entityId: coupon._id,
    summary: coupon.code,
    changes,
  });
  res.json({ success: true, coupon });
}

export async function deleteCoupon(req, res) {
  const coupon = await Coupon.findByIdAndDelete(req.valid.params.id);
  if (!coupon) throw notFound("Coupon");
  await audit(req, "coupon.delete", { entity: "Coupon", entityId: coupon._id, summary: coupon.code });
  res.json({ success: true });
}

// --- Reviews ---

export async function listReviews(req, res) {
  const p = paging(req.valid.query);
  const [reviews, total] = await Promise.all([
    Review.find().sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate("product", "name slug").lean(),
    Review.countDocuments(),
  ]);
  res.json({ success: true, reviews, ...pageMeta(p, total) });
}

export async function setReviewVisibility(req, res) {
  const { isHidden } = req.valid.body;
  const review = await Review.findByIdAndUpdate(req.valid.params.id, { $set: { isHidden } }, { returnDocument: "after" });
  if (!review) throw notFound("Review");
  await updateRating(review.product);
  await audit(req, isHidden ? "review.hide" : "review.show", { entity: "Review", entityId: review._id });
  res.json({ success: true, review });
}

// --- Timed sales ---

export async function listSales(req, res) {
  const sales = await Sale.find().sort({ startsAt: -1 }).limit(200).populate("categories", "name").populate("products", "name").lean();
  res.json({ success: true, sales });
}

/** A sale covers what it says it covers, and only that. */
async function checkSale(sale) {
  if (sale.endsAt <= sale.startsAt) throw invalid("endsAt", "The last day can't be before the first day.");
  if (sale.appliesTo !== "categories") sale.categories = [];
  if (sale.appliesTo !== "products") sale.products = [];
  if (sale.appliesTo === "categories") {
    if (!sale.categories.length) throw invalid("categories", "Choose at least one category.");
    if ((await Category.countDocuments({ _id: { $in: sale.categories } })) !== sale.categories.length) throw invalid("categories", "A chosen category no longer exists.");
  }
  if (sale.appliesTo === "products") {
    if (!sale.products.length) throw invalid("products", "Choose at least one product.");
    if ((await Product.countDocuments({ _id: { $in: sale.products } })) !== sale.products.length) throw invalid("products", "A chosen product no longer exists.");
  }
}

const saleSummary = (sale) => `${sale.name}, ${sale.percentOff}% off`;

export async function createSale(req, res) {
  const sale = new Sale(req.valid.body);
  await checkSale(sale);
  await sale.save();
  await audit(req, "sale.create", { entity: "Sale", entityId: sale._id, summary: saleSummary(sale) });
  res.status(201).json({ success: true, sale });
}

export async function updateSale(req, res) {
  const sale = await Sale.findById(req.valid.params.id);
  if (!sale) throw notFound("Sale");
  const before = sale.toObject();
  sale.set(req.valid.body);
  await checkSale(sale);
  await sale.save();
  await audit(req, "sale.update", { entity: "Sale", entityId: sale._id, summary: saleSummary(sale), changes: diff(before, sale.toObject(), Object.keys(req.valid.body)) });
  res.json({ success: true, sale });
}

/** Orders already placed keep the price they were placed at. */
export async function deleteSale(req, res) {
  const sale = await Sale.findByIdAndDelete(req.valid.params.id);
  if (!sale) throw notFound("Sale");
  await audit(req, "sale.delete", { entity: "Sale", entityId: sale._id, summary: saleSummary(sale) });
  res.json({ success: true });
}
