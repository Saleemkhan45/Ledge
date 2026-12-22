// Usage: npm run seed
// Adds the demo catalog. It only ever adds what is missing and never deletes or overwrites anything.
import mongoose from "mongoose";
import { connectDb, withTransaction } from "../config/db.js";
import { env, findEnvProblems } from "../config/env.js";
import Category from "../models/Category.js";
import Coupon from "../models/Coupon.js";
import Product from "../models/Product.js";
import { moveStock } from "../services/inventoryService.js";
import { slugify } from "../utils/format.js";
import { catalog, coupons, picturesOf, specsOf } from "./seedData.js";

async function main() {
  const problems = findEnvProblems();
  if (problems.length) throw new Error(problems.join("\n"));
  if (env.isProd) throw new Error("The demo catalog isn't meant for production.");
  await connectDb(env.mongoUri);

  const missing = [];
  for (const [sortOrder, { products, ...data }] of catalog.entries()) {
    const slug = slugify(data.name);
    const category = (await Category.findOne({ slug })) || (await Category.create({ ...data, slug, sortOrder }));
    for (const product of products) if (!(await Product.exists({ sku: product.sku }))) missing.push({ ...product, category: category._id });
  }
  missing.sort((a, b) => (a.launch || 0) - (b.launch || 0));
  for (const { stock, art, alt, specs, launch: _launch, ...product } of missing) {
    await withTransaction(async (session) => {
      const [created] = await Product.create([{ ...product, slug: slugify(product.name), images: picturesOf({ art, alt }), specs: specsOf({ specs }) }], { session });
      if (stock) await moveStock(session, { product: created._id, change: stock, type: "initial" });
    });
  }
  for (const coupon of coupons) {
    if (!(await Coupon.exists({ code: coupon.code }))) await Coupon.create(coupon);
  }
  console.log(`Demo catalog ready: ${missing.length} products added.`);
  console.log('Next, create your admin account: npm run create-admin -- you@example.com "Your Name"');
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
