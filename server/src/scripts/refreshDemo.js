// Usage: npm run seed:refresh
// Gives demo products from an earlier version their new pictures and specifications, and puts the demo categories in their new order.
// It changes only what still has its original demo value, so anything edited in the admin area is left alone.
import mongoose from "mongoose";
import { connectDb } from "../config/db.js";
import { env, findEnvProblems } from "../config/env.js";
import Category from "../models/Category.js";
import Product from "../models/Product.js";
import { slugify } from "../utils/format.js";
import { catalog, picturesOf, specsOf } from "./seedData.js";

const OLD_ORDER = { tableware: 0, lighting: 1, storage: 2, desk: 3, plants: 4 };

async function main() {
  const problems = findEnvProblems();
  if (problems.length) throw new Error(problems.join("\n"));
  await connectDb(env.mongoUri);

  const done = { pictures: 0, specifications: 0, categories: 0 };
  for (const [sortOrder, { name, products }] of catalog.entries()) {
    const slug = slugify(name);
    if (slug in OLD_ORDER) {
      done.categories += (await Category.updateOne({ slug, sortOrder: OLD_ORDER[slug] }, { $set: { sortOrder } })).modifiedCount;
    }
    for (const product of products) {
      const old = `/media/products/${product.art}`; // a line drawing at first, then two pictures on a pale wall
      const untouched = [{ "images.0.url": `${old}.svg`, images: { $size: 1 } }, { "images.0.url": `${old}.webp`, "images.1.url": `${old}-2.webp`, images: { $size: 2 } }];
      done.pictures += (await Product.updateOne({ sku: product.sku, $or: untouched }, { $set: { images: picturesOf(product) } })).modifiedCount;
      done.specifications += (await Product.updateOne({ sku: product.sku, "specs.0": { $exists: false } }, { $set: { specs: specsOf(product) } })).modifiedCount;
    }
  }
  console.log(`Demo catalog refreshed: ${done.pictures} products got new pictures, ${done.specifications} got specifications, ${done.categories} categories moved.`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
