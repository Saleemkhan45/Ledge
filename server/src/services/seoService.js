// What search engines and link previews (WhatsApp, Facebook, X) read. The shop is a single-page app, so the server
// fills in the title, description, picture and product details of catalogue pages before sending the page.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import Category from "../models/Category.js";
import Product from "../models/Product.js";
import { getSettings } from "../models/Settings.js";
import AppError from "../utils/AppError.js";
import { minorDigits } from "../utils/format.js";
import { liveSales, withSale } from "./saleService.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const START = "<!-- page:start -->";
const END = "<!-- page:end -->";
export const DEFAULT_PICTURE = "/images/heroAfternoon.webp";
const DEFAULT_DESCRIPTION = "Furniture, lamps, tableware and home décor, thoughtfully chosen for everyday living.";

/** Pages that belong to one visitor or do nothing for a search engine. */
export const PRIVATE_PATHS = ["/admin", "/api/", "/account", "/cart", "/checkout", "/orders", "/wishlist", "/notifications", "/profile", "/addresses", "/security",
  "/returns$", "/compare", "/track", "/login", "/register", "/verify-email", "/forgot-password", "/reset-password", "/newsletter/"];
const INFO_PAGES = ["/about", "/contact", "/returns-policy", "/privacy", "/terms"];

const site = () => env.clientUrl.replace(/\/+$/, "");
export const absolute = (url) => (/^https?:\/\//i.test(url || "") ? url : `${site()}${url?.startsWith("/") ? "" : "/"}${url || ""}`);
const escapeHtml = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const escapeXml = escapeHtml;
// "</script>" inside a value would end the block early.
const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
const shorten = (text, max = 160) => {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
};
const amount = (minor) => (minor / 10 ** minorDigits(env.currency)).toFixed(minorDigits(env.currency));
/** Pictures uploaded to Cloudinary are sent as JPEG at the size link previews use; WebP isn't shown everywhere. */
export const previewPicture = (url) => absolute(url).replace(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?!f_)/, "$1f_jpg,c_fill,w_1200,h_630/");

let template;
/** The built shop page. Read from disk (vercel.json bundles it with the function), or else from the site itself. */
async function loadTemplate() {
  for (const file of [path.join(process.cwd(), "dist/index.html"), path.join(here, "../../../dist/index.html")]) {
    try {
      return await readFile(file, "utf8");
    } catch {
      // try the next place
    }
  }
  if (!process.env.VERCEL) return null;
  const res = await fetch(`${site()}/index.html`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`The shop page answered ${res.status}`);
  return res.text();
}
/** For tests, which run without a built shop. */
export const useTemplate = (html) => {
  template = Promise.resolve(html);
};
export async function shopPage() {
  template ??= loadTemplate().then((html) => (html?.includes(START) ? html : null)).catch((error) => {
    template = undefined; // the next visitor tries again
    console.error("Couldn't read the shop page:", error.message);
    return null;
  });
  return template;
}

/** Puts a page's own tags in place of the defaults between the two markers. */
export function fillPage(html, { title, description, url, picture, type = "website", noindex = false, data = [] }) {
  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    noindex ? `<meta name="robots" content="noindex" />` : `<link rel="canonical" href="${escapeHtml(url)}" />`,
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(url)}" />`,
    `<meta property="og:image" content="${escapeHtml(picture)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    ...data.map(jsonLd),
  ];
  const start = html.indexOf(START);
  const end = html.indexOf(END);
  return `${html.slice(0, start + START.length)}\n    ${tags.join("\n    ")}\n    ${html.slice(end)}`;
}

const isReady = () => mongoose.connection.readyState === 1;
/** Without the database nothing can be said about a page, and it mustn't look missing to a search engine. */
const needDatabase = () => {
  if (!isReady()) throw new Error("The database isn't connected");
};

/** The product page's tags, or null when there is no such product for sale. */
export async function productPage(slug) {
  needDatabase();
  const [product, sales, settings] = await Promise.all([
    Product.findOne({ slug, isActive: true, isArchived: false }).populate("category", "name slug").lean(),
    liveSales(),
    getSettings(),
  ]);
  if (!product) return null;
  const live = withSale(product, sales);
  const store = settings.storeName;
  const url = `${site()}/products/${encodeURIComponent(product.slug)}`;
  const pictures = (product.images || []).map((image) => absolute(image.url));
  const variants = live.variants?.length ? live.variants : null;
  const prices = variants ? variants.map((v) => v.price ?? live.price) : [live.price];
  const inStock = variants ? variants.some((v) => v.stock > 0) : product.stock > 0;
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const availability = `https://schema.org/${inStock ? "InStock" : "OutOfStock"}`;
  const offers = low === high
    ? { "@type": "Offer", url, price: amount(low), priceCurrency: env.currency, availability, itemCondition: "https://schema.org/NewCondition",
      ...(live.sale ? { priceValidUntil: new Date(live.sale.endsAt).toISOString().slice(0, 10) } : {}) }
    : { "@type": "AggregateOffer", lowPrice: amount(low), highPrice: amount(high), offerCount: prices.length, priceCurrency: env.currency, availability };
  const data = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      description: shorten(product.description, 5000),
      sku: product.sku,
      url,
      ...(pictures.length ? { image: pictures } : {}),
      ...(product.category ? { category: product.category.name } : {}),
      brand: { "@type": "Brand", name: store },
      offers,
      ...(product.ratingCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: product.ratingAverage, reviewCount: product.ratingCount, bestRating: 5, worstRating: 1 } } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { name: "Shop", item: `${site()}/products` },
        ...(product.category ? [{ name: product.category.name, item: `${site()}/products?category=${encodeURIComponent(product.category.slug)}` }] : []),
        { name: product.name, item: url },
      ].map((crumb, i) => ({ "@type": "ListItem", position: i + 1, ...crumb })),
    },
  ];
  return {
    title: `${product.name} - ${store}`,
    description: shorten(product.description) || DEFAULT_DESCRIPTION,
    url,
    picture: previewPicture(product.images?.[0]?.url || DEFAULT_PICTURE),
    type: "product",
    data,
  };
}

/** The catalogue: one category, a search (kept out of search results) or everything. */
export async function catalogPage(query = {}) {
  needDatabase();
  const { storeName: store } = await getSettings();
  const slug = typeof query.category === "string" ? query.category : "";
  const category = slug ? await Category.findOne({ slug, isActive: true }).lean() : null;
  if (category) {
    const first = await Product.findOne({ category: category._id, isActive: true, isArchived: false, "images.0": { $exists: true } }).sort({ soldCount: -1 }).select("images").lean();
    return {
      title: `${category.name} - ${store}`,
      description: shorten(category.description) || `${category.name} from ${store}. ${DEFAULT_DESCRIPTION}`,
      url: `${site()}/products?category=${encodeURIComponent(category.slug)}`,
      picture: previewPicture(first?.images?.[0]?.url || DEFAULT_PICTURE),
    };
  }
  return {
    title: `Shop all - ${store}`,
    description: DEFAULT_DESCRIPTION,
    url: `${site()}/products`,
    picture: absolute(DEFAULT_PICTURE),
    noindex: Boolean(query.q) || Boolean(slug), // a search, or a category that doesn't exist
  };
}

export function robotsText() {
  return ["User-agent: *", ...PRIVATE_PATHS.map((p) => `Disallow: ${p}`), "", `Sitemap: ${site()}/sitemap.xml`, ""].join("\n");
}

export async function sitemapXml() {
  if (!isReady()) throw new AppError(503, "The sitemap needs the database. Try again in a minute.", "UNAVAILABLE");
  const [categories, products] = await Promise.all([
    Category.find({ isActive: true }).select("slug updatedAt").sort({ sortOrder: 1 }).lean(),
    Product.find({ isActive: true, isArchived: false }).select("slug updatedAt").sort({ createdAt: -1 }).limit(45000).lean(),
  ]);
  const day = (date) => (date ? new Date(date).toISOString().slice(0, 10) : null);
  const urls = [
    { loc: `${site()}/` },
    { loc: `${site()}/products` },
    ...categories.map((c) => ({ loc: `${site()}/products?category=${encodeURIComponent(c.slug)}`, lastmod: day(c.updatedAt) })),
    ...products.map((p) => ({ loc: `${site()}/products/${encodeURIComponent(p.slug)}`, lastmod: day(p.updatedAt) })),
    ...INFO_PAGES.map((p) => ({ loc: `${site()}${p}` })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${escapeXml(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`)
    .join("\n")}\n</urlset>\n`;
}
