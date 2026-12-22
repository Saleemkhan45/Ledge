// Search engines, link previews and the browser security policy, without the database.
import "../setup.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import mongoose from "mongoose";
import request from "supertest";

mongoose.set("bufferCommands", false);
const { default: app } = await import("../../src/app.js");
const { CSP } = await import("../../src/config/csp.js");
const { fillPage, previewPicture, robotsText, useTemplate } = await import("../../src/services/seoService.js");

const api = request(app);
const TEMPLATE = `<html><head><meta charset="UTF-8" />\n<!-- page:start -->\n<title>Ledge</title>\n<!-- page:end -->\n</head><body><div id="root"></div></body></html>`;

test("the built pages and the server send the same security policy", async () => {
  const vercel = JSON.parse(readFileSync(new URL("../../../vercel.json", import.meta.url), "utf8"));
  const sent = vercel.headers.find((h) => h.source === "/:path*").headers.find((h) => h.key === "Content-Security-Policy").value;
  assert.equal(sent, CSP);
  const res = await api.get("/api/v1/nope");
  const parts = (text) => text.split(/;\s*/);
  assert.deepEqual(parts(res.headers["content-security-policy"]), parts(CSP));
  assert.match(CSP, /script-src 'self';/);
  assert.match(CSP, /frame-ancestors 'none'/);
});

test("catalogue pages, robots.txt and the sitemap reach the server on Vercel", () => {
  const vercel = JSON.parse(readFileSync(new URL("../../../vercel.json", import.meta.url), "utf8"));
  const sources = vercel.rewrites.filter((r) => r.destination === "/api").map((r) => r.source);
  for (const path of ["/robots.txt", "/sitemap.xml", "/products", "/products/:slug"]) assert.ok(sources.includes(path), path);
  // Before the catch-all, which would otherwise send the plain page.
  assert.ok(vercel.rewrites.findIndex((r) => r.source === "/products/:slug") < vercel.rewrites.findIndex((r) => r.source === "/:path*"));
});

test("robots.txt keeps private pages out and names the sitemap", async () => {
  const res = await api.get("/robots.txt").expect(200).expect("Content-Type", /text\/plain/);
  assert.equal(res.text, robotsText());
  for (const line of ["Disallow: /admin", "Disallow: /api/", "Disallow: /checkout", "Disallow: /account", "Disallow: /wishlist"]) assert.ok(res.text.includes(`${line}\n`), line);
  assert.ok(!res.text.includes("Disallow: /products"));
  assert.ok(!res.text.includes("Disallow: /returns"), "the returns policy is a public page");
  assert.ok(res.text.includes("Sitemap: http://localhost:5173/sitemap.xml"));
});

test("page tags are escaped, and structured data can't end its script block early", () => {
  const html = fillPage(TEMPLATE, {
    title: `Mugs "& more" <b>`,
    description: "A <script>alert(1)</script> mug",
    url: "http://localhost:5173/products/mug",
    picture: "http://localhost:5173/media/mug.webp",
    type: "product",
    data: [{ name: "</script><script>alert(1)</script>" }],
  });
  assert.ok(html.includes("<title>Mugs &quot;&amp; more&quot; &lt;b&gt;</title>"));
  assert.ok(html.includes('content="A &lt;script&gt;alert(1)&lt;/script&gt; mug"'));
  assert.ok(html.includes('<link rel="canonical" href="http://localhost:5173/products/mug" />'));
  assert.ok(html.includes('<meta property="og:type" content="product" />'));
  assert.equal((html.match(/<\/script>/g) || []).length, 1, "only the block's own closing tag");
  assert.ok(html.includes("\\u003c/script>"));
  assert.ok(!html.includes("<title>Ledge</title>"), "the defaults are replaced");
  assert.ok(html.includes('<div id="root">'));
  const hidden = fillPage(TEMPLATE, { title: "Search", description: "d", url: "u", picture: "p", noindex: true });
  assert.ok(hidden.includes('<meta name="robots" content="noindex" />'));
  assert.ok(!hidden.includes("canonical"));
});

test("link preview pictures are full addresses, and uploaded ones are sent as JPEG", () => {
  assert.equal(previewPicture("/media/objects/mug.webp"), "http://localhost:5173/media/objects/mug.webp");
  assert.equal(
    previewPicture("https://res.cloudinary.com/demo/image/upload/v1/ledge/lamp.webp"),
    "https://res.cloudinary.com/demo/image/upload/f_jpg,c_fill,w_1200,h_630/v1/ledge/lamp.webp"
  );
  assert.equal(previewPicture("https://example.com/a.png"), "https://example.com/a.png");
});

test("without the database a catalogue page still opens as it is, never as missing, and isn't kept by the CDN", async () => {
  useTemplate(TEMPLATE);
  for (const path of ["/products/anything", "/products?category=lighting", "/products"]) {
    const res = await api.get(path).expect(200).expect("Content-Type", /html/);
    assert.equal(res.text, TEMPLATE, path);
    assert.equal(res.headers["vercel-cdn-cache-control"], undefined, path);
  }
  await api.get("/sitemap.xml").expect(503);
});
