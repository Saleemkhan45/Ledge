import "../setup.js";
import assert from "node:assert/strict";
import { test } from "node:test";

const { computeTotals, couponProblem, discountFor, refundValue } = await import("../../src/utils/pricing.js");
const { nextStatuses } = await import("../../src/utils/orderStatus.js");
const { can, permissionsFor, ROLE_PERMISSIONS, SUPER_ADMIN_ONLY } = await import("../../src/config/permissions.js");
const { codeAt, toBase32, verifyCode } = await import("../../src/utils/totp.js");
const { decrypt, encrypt } = await import("../../src/utils/crypto.js");
const { csvCell, escapeHtml, minorDigits, money, slugify } = await import("../../src/utils/format.js");
const { sniffImage } = await import("../../src/middleware/upload.js");
const { isSafeImageUrl } = await import("../../src/validators/index.js");
const { cleanSetting, findEnvProblems, env } = await import("../../src/config/env.js");
const { livePromo } = await import("../../src/models/Settings.js");
const { salePrice, saleFor, withSale } = await import("../../src/services/saleService.js");

const settings = { shippingFee: 600, freeShippingThreshold: 7500, taxRateBps: 825 };
const coupon = (over = {}) => ({ isActive: true, type: "percent", value: 10, minSubtotal: 0, maxDiscount: null, usageLimit: null, perCustomerLimit: null, usedCount: 0, ...over });

test("totals: discount comes off before tax, shipping is not taxed, and everything is a whole number", () => {
  const lines = [{ unitPrice: 1999, quantity: 3 }];
  const { deliveryOptions: _options, ...totals } = computeTotals({ lines, coupon: coupon(), settings });
  assert.deepEqual(totals, { subtotal: 5997, discount: 599, shippingFee: 600, tax: 445, total: 6443, delivery: "standard" });
});

test("totals: free shipping is judged after the discount", () => {
  const lines = [{ unitPrice: 7500, quantity: 1 }];
  assert.equal(computeTotals({ lines, settings }).shippingFee, 0);
  assert.equal(computeTotals({ lines, coupon: coupon(), settings }).shippingFee, 600);
  assert.equal(computeTotals({ lines: [], settings }).total, 0);
});

test("delivery: express has its own fee, is never free, and is offered only when switched on", () => {
  const lines = [{ unitPrice: 8000, quantity: 1 }];
  const days = { standardMinDays: 3, standardMaxDays: 5, expressMinDays: 1, expressMaxDays: 2, expressFee: 1500 };
  const off = computeTotals({ lines, settings: { ...settings, ...days, expressEnabled: false }, delivery: "express" });
  assert.equal(off.delivery, "standard", "asking for express when it is off gets standard");
  assert.deepEqual(off.deliveryOptions.map((o) => o.id), ["standard"]);
  const on = { ...settings, ...days, expressEnabled: true };
  const express = computeTotals({ lines, settings: on, delivery: "express" });
  assert.deepEqual([express.delivery, express.shippingFee, express.total], ["express", 1500, 8000 + 1500 + 660]);
  assert.equal(computeTotals({ lines, settings: on }).shippingFee, 0, "standard is free above the threshold, express is not");
  assert.deepEqual(express.deliveryOptions, [{ id: "standard", fee: 0, minDays: 3, maxDays: 5 }, { id: "express", fee: 1500, minDays: 1, maxDays: 2 }]);
  assert.equal(computeTotals({ lines: [], settings: on, delivery: "express" }).shippingFee, 0);
});

test("coupons: a discount never exceeds its cap or the order", () => {
  assert.equal(discountFor(coupon({ value: 50, maxDiscount: 1000 }), 9000), 1000);
  assert.equal(discountFor(coupon({ type: "fixed", value: 5000 }), 1200), 1200);
});

test("coupons: every limit is enforced", () => {
  const past = new Date(Date.now() - 1000);
  const future = new Date(Date.now() + 100_000);
  const cases = [
    [null, {}, /isn't valid/],
    [coupon({ isActive: false }), {}, /isn't valid/],
    [coupon({ startsAt: future }), {}, /isn't active yet/],
    [coupon({ expiresAt: past }), {}, /expired/],
    [coupon({ usageLimit: 5, usedCount: 5 }), {}, /fully used/],
    [coupon({ perCustomerLimit: 1 }), { timesUsed: 1 }, /already used/],
    [coupon({ minSubtotal: 5001 }), {}, /minimum/],
  ];
  for (const [c, extra, expected] of cases) assert.match(couponProblem(c, { subtotal: 5000, ...extra }), expected);
  assert.equal(couponProblem(coupon(), { subtotal: 5000 }), null);
});

test("refund value: returning every item in parts never exceeds what was paid", () => {
  const order = { subtotal: 5997, discount: 599, tax: 445 };
  const one = refundValue(order, [{ unitPrice: 1999, quantity: 1 }]);
  const all = refundValue(order, [{ unitPrice: 1999, quantity: 3 }]);
  assert.equal(all, 5997 - 599 + 445);
  assert.ok(one * 3 <= all);
});

test("order status: only legal steps are offered, and staff can't confirm an unpaid card order", () => {
  assert.deepEqual(nextStatuses({ status: "processing", paymentMethod: "cod", paymentStatus: "pending" }), ["shipped", "cancelled"]);
  assert.deepEqual(nextStatuses({ status: "shipped", paymentMethod: "cod" }), ["delivered"]);
  assert.deepEqual(nextStatuses({ status: "delivered", paymentMethod: "cod" }), []);
  assert.deepEqual(nextStatuses({ status: "pending", paymentMethod: "stripe", paymentStatus: "pending" }), ["cancelled"]);
});

test("permissions: customers have none, and super admin rights can't be granted as extras", () => {
  assert.deepEqual(permissionsFor({ role: "customer", permissions: ["orders.read"] }), []);
  assert.equal(can({ role: "order_staff", permissions: [] }, "refunds.create"), false);
  assert.equal(can({ role: "order_staff", permissions: ["refunds.create"] }, "refunds.create"), true);
  for (const p of SUPER_ADMIN_ONLY) {
    assert.equal(can({ role: "manager", permissions: [p] }, p), false);
    assert.ok(ROLE_PERMISSIONS.super_admin.includes(p));
  }
});

test("two-step codes match the RFC 6238 examples", () => {
  const secret = toBase32(Buffer.from("12345678901234567890"));
  assert.equal(codeAt(secret, Math.floor(59 / 30)), "287082");
  assert.equal(codeAt(secret, Math.floor(1111111109 / 30)), "081804");
  assert.equal(codeAt(secret, Math.floor(20000000000 / 30)), "353130");
});

test("two-step codes can't be reused and allow one step of clock drift", () => {
  const secret = toBase32(Buffer.from("12345678901234567890"));
  const now = 1_700_000_000_000;
  const step = Math.floor(now / 30_000);
  assert.equal(verifyCode(secret, codeAt(secret, step), { now }), step);
  assert.equal(verifyCode(secret, codeAt(secret, step), { now, lastStep: step }), null);
  assert.equal(verifyCode(secret, codeAt(secret, step - 1), { now }), step - 1);
  assert.equal(verifyCode(secret, codeAt(secret, step - 2), { now }), null);
});

test("two-step secrets are encrypted, and tampering is detected", () => {
  const box = encrypt("SECRET");
  assert.ok(!box.includes("SECRET"));
  assert.equal(decrypt(box), "SECRET");
  const [iv, tag, data] = box.split(".");
  const flipped = Buffer.from(data, "base64url");
  flipped[0] ^= 1;
  assert.throws(() => decrypt([iv, tag, flipped.toString("base64url")].join(".")));
});

test("rupees are stored in paisa, whatever this version of Node thinks", () => {
  assert.deepEqual(["PKR", "USD", "JPY", "KWD"].map(minorDigits), [2, 2, 0, 3]);
  assert.match(money(500000, "PKR"), /^Rs\s?5,000(\.00)?$/);
  assert.match(money(499950, "PKR"), /^Rs\s?4,999\.50$/);
  assert.equal(money(1800, "USD"), "$18.00");
});

test("output helpers neutralise spreadsheet formulas and HTML", () => {
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(escapeHtml('<img src="x">'), "&lt;img src=&quot;x&quot;&gt;");
  assert.equal(slugify("  Café & Crème — No. 5 "), "cafe-creme-no-5");
});

test("uploads are judged by content, and image addresses by scheme", () => {
  assert.equal(sniffImage(Buffer.from("<svg onload=alert(1)>")), null);
  assert.equal(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), "jpeg");
  for (const bad of ["javascript:alert(1)", "http://x.com/a.png", "/media/../.env", "data:image/svg+xml,x", 5]) assert.equal(isSafeImageUrl(bad), false, String(bad));
  assert.equal(isSafeImageUrl("https://res.cloudinary.com/a.png"), true);
  assert.equal(isSafeImageUrl("/media/products/mug.svg"), true);
});

test("settings lose stray quote marks from a pasted .env line", () => {
  assert.equal(cleanSetting('mongodb://u:p@h/db?authSource=admin"'), "mongodb://u:p@h/db?authSource=admin");
  assert.equal(cleanSetting('"abcd efgh ijkl mnop"'), "abcd efgh ijkl mnop");
  assert.equal(cleanSetting(" 'Ledge <shop@example.com>' "), "Ledge <shop@example.com>");
  assert.equal(cleanSetting("plain"), "plain");
  assert.equal(cleanSetting(undefined), undefined);
});

test("production refuses weak or insecure configuration", () => {
  const good = { ...env, isProd: true, mongoUri: "x", clientUrl: "https://a.com", adminUrl: "https://b.com", apiUrl: "https://c.com" };
  assert.deepEqual(findEnvProblems(good, { email: true }), []);
  assert.equal(findEnvProblems({ ...good, adminMfaRequired: false }, { email: true }).length, 1);
  assert.equal(findEnvProblems({ ...good, clientUrl: "http://a.com" }, { email: true }).length, 1);
  assert.ok(findEnvProblems({ ...good, accessSecret: "short" }, { email: true }).length >= 1);
});

test("the home page banner shows only while it is on, has a headline and is within its days", () => {
  const now = new Date("2030-06-15T12:00:00Z");
  const promo = { isActive: true, title: "Sale", text: "", linkLabel: "", linkUrl: "", tone: "forest", startsAt: null, endsAt: null };
  assert.equal(livePromo(promo, now).title, "Sale");
  assert.equal(livePromo({ ...promo, isActive: false }, now), null);
  assert.equal(livePromo({ ...promo, title: "" }, now), null);
  assert.equal(livePromo({ ...promo, startsAt: new Date("2030-06-16T00:00:00Z") }, now), null);
  assert.equal(livePromo({ ...promo, endsAt: new Date("2030-06-14T23:59:59Z") }, now), null);
  assert.ok(livePromo({ ...promo, startsAt: new Date("2030-06-15T00:00:00Z"), endsAt: new Date("2030-06-15T23:59:59Z") }, now));
  assert.equal(livePromo(undefined, now), null);
  assert.equal("startsAt" in livePromo(promo, now), false); // only what the page needs
});

test("timed sales: whole-unit prices, never higher, and options cut by the same percentage", () => {
  assert.equal(salePrice(1000, 25), 800, "$7.50 rounds to $8");
  assert.equal(salePrice(999, 10), 900);
  assert.equal(salePrice(50, 10), 50, "a price below one unit is never raised");
  const sales = [
    { name: "Big", percentOff: 40, appliesTo: "products", keys: new Set(["p1"]), endsAt: new Date() },
    { name: "Small", percentOff: 10, appliesTo: "all", keys: new Set(), endsAt: new Date() },
  ];
  assert.equal(saleFor(sales, { _id: "p1", category: "c" }).name, "Big", "the bigger cut comes first");
  assert.equal(saleFor(sales, { _id: "p2", category: "c" }).name, "Small");
  const product = { _id: "p1", category: "c", price: 10_000, compareAtPrice: null, variants: [{ price: null }, { price: 20_000 }] };
  const live = withSale(product, sales);
  assert.deepEqual([live.price, live.compareAtPrice, live.variants[0].price, live.variants[1].price, live.variants[1].compareAtPrice], [6000, 10_000, null, 12_000, 20_000]);
  assert.equal(withSale(product, []), product, "no sale, no change");
});
