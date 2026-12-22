// Served outside /api: vercel.json sends /robots.txt, /sitemap.xml and the catalogue pages here.
import { Router } from "express";
import { absolute, catalogPage, fillPage, productPage, robotsText, shopPage, sitemapXml } from "../services/seoService.js";

const router = Router();

/** Browsers always ask again; Vercel's CDN keeps a copy for a while, so a page doesn't wait for the database each time. */
const cacheFor = (res, seconds) => {
  res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  if (seconds) res.setHeader("Vercel-CDN-Cache-Control", `max-age=${seconds}, stale-while-revalidate=86400`);
};

router.get("/robots.txt", (req, res) => {
  cacheFor(res, 3600);
  res.type("text/plain").send(robotsText());
});

router.get("/sitemap.xml", async (req, res) => {
  cacheFor(res, 3600);
  res.type("application/xml").send(await sitemapXml());
});

/** The shop page with this page's tags. Any problem still sends the plain page, so the shop itself keeps working. */
const page = (describe) => async (req, res, next) => {
  const html = await shopPage();
  if (!html) return next();
  let tags = null;
  try {
    tags = await describe(req);
  } catch (error) {
    console.error("Couldn't describe the page:", error.message);
    cacheFor(res, 0);
    return res.type("html").send(html);
  }
  if (!tags) {
    cacheFor(res, 60);
    return res.status(404).type("html").send(fillPage(html, { ...(await catalogPage()), title: "Page not found", url: absolute(req.path), noindex: true }));
  }
  cacheFor(res, 300);
  res.type("html").send(fillPage(html, tags));
};

router.get("/products", page((req) => catalogPage(req.query)));
router.get("/products/:slug", page((req) => productPage(req.params.slug)));

export default router;
