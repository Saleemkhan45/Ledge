// The whole store against a real MongoDB: npm run test:integration
// Uses MONGO_TEST_URI, whose database name must end in _test because it is emptied first.
import "../setup.js";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import Stripe from "stripe";
import request from "supertest";

const uri = process.env.MONGO_TEST_URI || "";
const dbName = uri ? new URL(uri.replace(/^mongodb(\+srv)?:/, "http:").replace(/,[^/]+/, "")).pathname.slice(1) : "";
const skip = !uri ? "MONGO_TEST_URI is not set" : !dbName.endsWith("_test") ? "The database name in MONGO_TEST_URI must end in _test" : false;

const { default: app } = await import("../../src/app.js");
const { connectDb } = await import("../../src/config/db.js");
const { default: User } = await import("../../src/models/User.js");
const { default: Order } = await import("../../src/models/Order.js");
const { default: Payment } = await import("../../src/models/Payment.js");
const { default: Product } = await import("../../src/models/Product.js");
const { default: InventoryMovement } = await import("../../src/models/InventoryMovement.js");
const { default: AuditLog } = await import("../../src/models/AuditLog.js");
const { default: Notification } = await import("../../src/models/Notification.js");
const { default: Session } = await import("../../src/models/Session.js");
const { default: Settings } = await import("../../src/models/Settings.js");
const { default: StockAlert } = await import("../../src/models/StockAlert.js");
const { default: Subscriber } = await import("../../src/models/Subscriber.js");
const { hashToken } = await import("../../src/utils/crypto.js");
const { createEmailChange, createEmailConfirmation, createOneTimeToken } = await import("../../src/services/tokenService.js");
const { sendStockAlerts } = await import("../../src/services/stockAlertService.js");
const { setStripeClient } = await import("../../src/services/stripeService.js");
const { findOrCreate } = await import("../../src/controllers/googleController.js");
const { codeAt } = await import("../../src/utils/totp.js");

const PASSWORD = "correct horse battery";
const address = { fullName: "Ada Buyer", phone: "+1 555 0100", address: "1 Main St", city: "Springfield", postalCode: "12345", country: "US" };
const ctx = { refunds: [] };
let keyCounter = 0;
const newKey = () => `test-key-${Date.now()}-${(keyCounter += 1)}`;

const realStripe = new Stripe("sk_test_fake");
setStripeClient({
  webhooks: realStripe.webhooks,
  checkout: {
    sessions: {
      create: async (input) => {
        if (ctx.stripeDown) throw new Error("network down");
        return { id: `cs_${input.metadata.paymentId}`, url: "https://checkout.stripe.test/pay" };
      },
      retrieve: async (id) => ({ id, status: "open", url: "https://checkout.stripe.test/pay" }),
      expire: async () => ({}),
    },
  },
  refunds: {
    create: async (input, options) => {
      ctx.refunds.push({ ...input, ...options });
      return { id: `re_${ctx.refunds.length}` };
    },
  },
});

const call = (method, path, { token, body } = {}) => {
  const req = request(app)[method](`/api/v1${path}`);
  if (token) req.set("Authorization", `Bearer ${token}`);
  return body ? req.send(body) : req;
};
const stockOf = async (id) => (await Product.findById(id)).stock;
const cookieOf = (res) => res.headers["set-cookie"][0].split(";")[0];

async function sendWebhook(type, object) {
  const payload = JSON.stringify({ id: "evt_1", object: "event", type, data: { object } });
  const signature = realStripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_test_fake" });
  return request(app).post("/api/v1/payments/webhook").set("Content-Type", "application/json").set("Stripe-Signature", signature).send(payload);
}

async function buy({ token, email, items, paymentMethod = "cod", couponCode, key = newKey() }) {
  const quote = await call("post", "/cart/quote", { token, body: { items, couponCode } }).expect(200);
  return call("post", "/orders", {
    token,
    body: { items, email, paymentMethod, couponCode, shippingAddress: address, expectedTotal: quote.body.quote.total, idempotencyKey: key },
  });
}

before(async () => {
  if (skip) return;
  await connectDb(uri);
  await Promise.all(Object.values(mongoose.models).map((m) => m.collection.deleteMany({})));
  await Settings.create({ shippingFee: 600, freeShippingThreshold: 7500 });
});
after(() => mongoose.disconnect());

test("sign-up, email confirmation and login", { skip }, async () => {
  const body = { name: "Ada", email: "Ada@Example.com", password: PASSWORD };
  const first = await call("post", "/auth/register", { body }).expect(201);
  const again = await call("post", "/auth/register", { body }).expect(201);
  assert.deepEqual(again.body, first.body, "an existing address must not be revealed");
  assert.equal(await User.countDocuments(), 1);

  await call("post", "/auth/login", { body: { email: body.email, password: PASSWORD } }).expect(403);
  const user = await User.findOne({ email: "ada@example.com" }).select("+password");
  assert.ok(user.password.startsWith("$2"));
  const earlier = await createEmailConfirmation(user);
  const { token, code } = await createEmailConfirmation(user);
  const wrong = code === "000000" ? "111111" : "000000";
  await call("post", "/auth/verify-code", { body: { email: user.email, code: wrong } }).expect(400);
  if (earlier.code !== code) await call("post", "/auth/verify-code", { body: { email: user.email, code: earlier.code } }).expect(400); // only the newest code
  await call("post", "/auth/verify-code", { body: { email: "nobody@example.com", code } }).expect(400);
  await call("post", "/auth/resend-verification", { body: { email: "nobody@example.com" } }).expect(200); // says nothing about who has an account
  assert.equal((await User.findById(user._id)).isVerified, false);
  await call("post", "/auth/verify-code", { body: { email: user.email, code } }).expect(200);
  await call("post", "/auth/verify-email", { body: { token } }).expect(200);
  await call("post", "/auth/verify-email", { body: { token: earlier.token } }).expect(200); // an earlier email, opened again

  const res = await call("post", "/auth/login", { body: { email: body.email, password: PASSWORD } }).expect(200);
  assert.equal(res.body.user.password, undefined);
  assert.match(res.headers["set-cookie"][0], /HttpOnly/);
  ctx.customer = res.body.accessToken;
  ctx.customerId = res.body.user.id;
  ctx.cookie = cookieOf(res);
});

test("refresh tokens rotate, and reusing an old one ends the login", { skip }, async () => {
  const refresh = (cookie) => request(app).post("/api/v1/auth/refresh").set("X-Client", "storefront").set("Cookie", cookie);
  const second = await refresh(ctx.cookie).expect(200);
  const newest = cookieOf(second);
  assert.notEqual(newest, ctx.cookie);
  await refresh(ctx.cookie).expect(200); // two tabs at the same moment
  await Session.updateMany({ rotatedAt: { $ne: null } }, { $set: { rotatedAt: new Date(Date.now() - 60_000) } });
  await refresh(ctx.cookie).expect(401); // a stolen copy used later
  await refresh(newest).expect(401); // the whole login is over
});

test("five wrong passwords lock the account for a while", { skip }, async () => {
  await User.create({ name: "Lock", email: "lock@example.com", password: PASSWORD, isVerified: true });
  const attempt = (password) => call("post", "/auth/login", { body: { email: "lock@example.com", password } });
  for (let i = 0; i < 5; i += 1) await attempt("wrong password").expect(401);
  await attempt(PASSWORD).expect(429);
});

test("Google sign-in never keeps a password set by someone who didn't own the address", { skip }, async () => {
  await User.create({ name: "Attacker", email: "victim@example.com", password: PASSWORD });
  const user = await findOrCreate({ sub: "g-1", email: "victim@example.com", email_verified: true, name: "Victim" });
  assert.equal((await User.findById(user._id).select("+password")).password, undefined);
  assert.equal(String((await findOrCreate({ sub: "g-1" }))._id), String(user._id));
  assert.equal(await findOrCreate({ sub: "g-2", email: "x@example.com", email_verified: false }), null);
  await findOrCreate({ sub: "g-3", email: "fresh@example.com", email_verified: true, name: "Fresh" });
});

test("admin login needs a second step, and codes work once", { skip }, async () => {
  await User.create({ name: "Boss", email: "boss@example.com", password: PASSWORD, role: "super_admin", isVerified: true });
  const login = () => call("post", "/auth/admin/login", { body: { email: "boss@example.com", password: PASSWORD } });

  const setup = await login().expect(200);
  assert.equal(setup.body.step, "setup");
  assert.equal(setup.body.accessToken, undefined);
  const code = codeAt(setup.body.secret, Math.floor(Date.now() / 30_000));
  const done = await call("post", "/auth/admin/verify", { body: { mfaToken: setup.body.mfaToken, code } }).expect(200);
  assert.equal(done.body.recoveryCodes.length, 8);
  ctx.admin = done.body.accessToken;

  const next = await login().expect(200);
  assert.equal(next.body.step, "code");
  assert.equal(next.body.secret, undefined);
  await call("post", "/auth/admin/verify", { body: { mfaToken: next.body.mfaToken, code } }).expect(401); // already used
  const recovery = { mfaToken: next.body.mfaToken, code: done.body.recoveryCodes[0] };
  await call("post", "/auth/admin/verify", { body: recovery }).expect(200);
  await call("post", "/auth/admin/verify", { body: recovery }).expect(401);

  await call("post", "/auth/admin/login", { body: { email: "ada@example.com", password: PASSWORD } }).expect(401);
});

test("a product created by the admin appears in the store from the same database", { skip }, async () => {
  const category = await call("post", "/admin/categories", { token: ctx.admin, body: { name: "Mugs" } }).expect(201);
  const create = (body) => call("post", "/admin/products", { token: ctx.admin, body: { description: "Nice", category: category.body.category._id, ...body } });
  const mug = await create({ name: "Blue mug", sku: "MUG-1", price: 1000, stock: 10, images: [{ url: "https://img.example/mug.png" }] }).expect(201);
  const rare = await create({ name: "Rare mug", sku: "MUG-2", price: 5000, stock: 1 }).expect(201);
  const draft = await create({ name: "Secret mug", sku: "MUG-3", price: 1, isActive: false }).expect(201);
  await create({ name: "Copy", sku: "mug-1", price: 1 }).expect(409);
  [ctx.mug, ctx.rare] = [mug.body.product._id, rare.body.product._id];
  assert.equal(mug.body.product.stock, 10);

  const list = await call("get", "/products?q=mug&sort=price-asc").expect(200);
  assert.deepEqual(list.body.products.map((p) => p.name), ["Blue mug", "Rare mug"]);
  assert.equal((await call("get", "/products?q=blu").expect(200)).body.total, 1, "part of a word");
  await call("get", "/products/blue-mug").expect(200);
  await call("get", `/products/${draft.body.product._id}`).expect(404);
  assert.equal(await InventoryMovement.countDocuments({ type: "initial" }), 2);
});

test("cash order: stock moves, the price is snapshotted, and a repeat creates nothing new", { skip }, async () => {
  const key = newKey();
  const items = [{ product: ctx.mug, quantity: 2 }];
  const first = await buy({ token: ctx.customer, items, key });
  assert.equal(first.status, 201);
  assert.equal(first.body.order.status, "confirmed");
  assert.equal(first.body.order.total, 2000 + 600);
  const again = await buy({ token: ctx.customer, items, key });
  assert.equal(again.body.order.id, first.body.order.id);
  assert.equal(await Order.countDocuments(), 1);
  assert.equal(await stockOf(ctx.mug), 8);
  ctx.order = first.body.order;

  await call("patch", `/admin/products/${ctx.mug}`, { token: ctx.admin, body: { price: 600 } }).expect(200);
  assert.equal((await call("get", `/products/${ctx.mug}`)).body.product.price, 600);
  const detail = await call("get", `/orders/${ctx.order.id}`, { token: ctx.customer }).expect(200);
  assert.equal(detail.body.order.items[0].unitPrice, 1000);
});

test("a stale total and an invented price are both refused", { skip }, async () => {
  const body = { items: [{ product: ctx.mug, quantity: 1, unitPrice: 1 }], email: "g@example.com", paymentMethod: "cod", shippingAddress: address, idempotencyKey: newKey() };
  const res = await call("post", "/orders", { body: { ...body, expectedTotal: 1 } }).expect(409);
  assert.equal(res.body.code, "CART_CHANGED");
  assert.equal(await stockOf(ctx.mug), 8);
});

test("two guests racing for the last item: exactly one gets it", { skip }, async () => {
  const items = [{ product: ctx.rare, quantity: 1 }];
  const results = await Promise.all(["a@example.com", "b@example.com", "c@example.com"].map((email) => buy({ email, items })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409]);
  assert.equal(await stockOf(ctx.rare), 0);
  assert.equal(await InventoryMovement.countDocuments({ product: ctx.rare, type: "sale" }), 1);
});

test("customers can't see each other's orders, and tracking hides the address", { skip }, async () => {
  await User.create({ name: "Eve", email: "eve@example.com", password: PASSWORD, isVerified: true });
  const eve = (await call("post", "/auth/login", { body: { email: "eve@example.com", password: PASSWORD } })).body.accessToken;
  await call("get", `/orders/${ctx.order.id}`, { token: eve }).expect(404);
  await call("post", `/orders/${ctx.order.id}/cancel`, { token: eve }).expect(404);
  const { orderNumber } = ctx.order;
  await call("post", "/orders/track", { body: { orderNumber, email: "eve@example.com" } }).expect(404);
  const res = await call("post", "/orders/track", { body: { orderNumber, email: "ada@example.com" } }).expect(200);
  assert.ok(!JSON.stringify(res.body).includes("Main St"));
});

test("coupons: the per-customer limit holds, and cancelling gives the use back", { skip }, async () => {
  await call("post", "/admin/coupons", { token: ctx.admin, body: { code: "half", type: "percent", value: 50, perCustomerLimit: 1 } }).expect(201);
  const items = [{ product: ctx.mug, quantity: 1 }];
  const order = await buy({ token: ctx.customer, items, couponCode: "HALF" });
  assert.equal(order.body.order.total, 300 + 600);
  const second = await buy({ token: ctx.customer, items, couponCode: "HALF" });
  assert.equal(second.body.code, "COUPON");
  const stock = await stockOf(ctx.mug);
  await call("post", `/orders/${order.body.order.id}/cancel`, { token: ctx.customer }).expect(200);
  await call("post", `/orders/${order.body.order.id}/cancel`, { token: ctx.customer }).expect(409);
  assert.equal(await stockOf(ctx.mug), stock + 1);
  assert.equal((await buy({ token: ctx.customer, items, couponCode: "HALF" })).status, 201);
});

test("card order: only a signed webhook with the right amount confirms it", { skip }, async () => {
  const res = await buy({ email: "card@example.com", items: [{ product: ctx.mug, quantity: 1 }], paymentMethod: "stripe" });
  assert.equal(res.body.checkoutUrl, "https://checkout.stripe.test/pay");
  assert.equal(res.body.order.status, "pending");
  const { id } = res.body.order;
  const payment = await Payment.findOne({ order: id });
  await call("patch", `/admin/orders/${id}/status`, { token: ctx.admin, body: { status: "confirmed" } }).expect(409);

  const session = { payment_status: "paid", metadata: { orderId: id, paymentId: String(payment._id) }, payment_intent: "pi_1", currency: "usd" };
  await sendWebhook("checkout.session.completed", { ...session, amount_total: 1 });
  assert.equal((await Order.findById(id)).paymentStatus, "pending");
  assert.equal((await sendWebhook("checkout.session.completed", { ...session, amount_total: payment.amount })).status, 200);
  assert.equal((await sendWebhook("checkout.session.completed", { ...session, amount_total: payment.amount })).status, 200); // Stripe repeats itself
  const paid = await Order.findById(id);
  assert.deepEqual([paid.status, paid.paymentStatus], ["confirmed", "paid"]);
  assert.equal(await Notification.countDocuments({ title: `New order ${paid.orderNumber}` }), 1);
  ctx.cardOrder = { id, total: payment.amount };
});

test("refunds: never more than was paid, and a repeated click refunds once", { skip }, async () => {
  const { id, total } = ctx.cardOrder;
  const refund = (amount, key) => call("post", `/admin/orders/${id}/refund`, { token: ctx.admin, body: { amount, key, reason: "Test" } });
  const key = newKey();
  await refund(200, key).expect(201);
  await refund(200, key).expect(201);
  assert.equal(ctx.refunds.length, 1);
  await refund(total, newKey()).expect(409);
  const race = await Promise.all([refund(total - 200, newKey()), refund(total - 200, newKey())]);
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await Order.findById(id)).paymentStatus, "refunded");
  await sendWebhook("charge.refunded", { payment_intent: "pi_1", amount_refunded: total });
  assert.equal((await Payment.findOne({ order: id })).refundedAmount, total);
});

test("unpaid card orders give their stock back when payment expires or can't start", { skip }, async () => {
  const items = [{ product: ctx.mug, quantity: 1 }];
  const stock = await stockOf(ctx.mug);
  const res = await buy({ email: "late@example.com", items, paymentMethod: "stripe" });
  assert.equal(await stockOf(ctx.mug), stock - 1);
  const expired = { metadata: { orderId: res.body.order.id } };
  assert.equal((await sendWebhook("checkout.session.expired", expired)).status, 200);
  assert.equal((await sendWebhook("checkout.session.expired", expired)).status, 200);
  assert.equal(await stockOf(ctx.mug), stock);

  ctx.stripeDown = true;
  assert.equal((await buy({ email: "down@example.com", items, paymentMethod: "stripe" })).status, 502);
  ctx.stripeDown = false;
  assert.equal(await stockOf(ctx.mug), stock);
});

test("shipping, delivery, review, return and refund", { skip }, async () => {
  const { id } = ctx.order;
  const move = (body) => call("patch", `/admin/orders/${id}/status`, { token: ctx.admin, body });
  const order = (await call("get", `/orders/${id}`, { token: ctx.customer })).body.order;
  const returnBody = { orderId: id, items: [{ orderItem: order.items[0]._id, quantity: 1 }], reason: "damaged" };

  await move({ status: "delivered" }).expect(409); // no skipping steps
  await move({ status: "processing" }).expect(200);
  await move({ status: "shipped" }).expect(422); // needs tracking
  await call("post", `/orders/${id}/cancel`, { token: ctx.customer }).expect(409);
  await move({ status: "shipped", tracking: { carrier: "DHL", number: "123" } }).expect(200);
  await call("post", "/returns", { token: ctx.customer, body: returnBody }).expect(409);
  await call("post", `/products/${ctx.mug}/reviews`, { token: ctx.customer, body: { rating: 5 } }).expect(403);
  await move({ status: "delivered" }).expect(200);
  assert.equal((await Order.findById(id)).paymentStatus, "paid", "cash is collected at the door");

  await call("post", `/products/${ctx.mug}/reviews`, { token: ctx.customer, body: { rating: 4, comment: "Good" } }).expect(201);
  assert.equal((await Product.findById(ctx.mug)).ratingAverage, 4);

  // Two mugs were bought. Three requests at once may return two between them.
  const results = await Promise.all([1, 2, 3].map(() => call("post", "/returns", { token: ctx.customer, body: returnBody })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 201, 409]);
  const returnId = results.find((r) => r.status === 201).body.return._id;
  const step = (body) => call("patch", `/admin/returns/${returnId}`, { token: ctx.admin, body });
  const stock = await stockOf(ctx.mug);
  await step({ status: "refunded" }).expect(409);
  await step({ status: "approved" }).expect(200);
  await step({ status: "received", restock: true }).expect(200);
  assert.equal(await stockOf(ctx.mug), stock + 1);
  await step({ status: "refunded" }).expect(200);
  assert.equal((await Payment.findOne({ order: id })).refundedAmount, 1000);
});

test("stock can't go below zero, and every change is recorded", { skip }, async () => {
  const adjust = (change, type) => call("post", `/admin/inventory/${ctx.mug}/adjust`, { token: ctx.admin, body: { change, type } });
  await adjust(-9999, "correction").expect(409);
  await adjust(5, "restock").expect(200);
  const [sum] = await InventoryMovement.aggregate([{ $match: { product: new mongoose.Types.ObjectId(ctx.mug) } }, { $group: { _id: null, total: { $sum: "$change" } } }]);
  assert.equal(sum.total, await stockOf(ctx.mug), "movements add up to the stock level");
});

test("products with options: each combination has its own SKU, price and stock, all the way through orders", { skip }, async () => {
  const { body: { categories } } = await call("get", "/admin/categories", { token: ctx.admin }).expect(200);
  const options = [{ name: "Colour", values: ["Oat", "Moss"] }, { name: "Size", values: ["S", "L"] }];
  const variants = [
    { values: ["Oat", "S"], sku: "THROW-OAT-S", price: null, stock: 3 },
    { values: ["Oat", "L"], sku: "THROW-OAT-L", price: null, stock: 0 },
    { values: ["Moss", "S"], sku: "THROW-MOSS-S", price: null, stock: 2 },
    { values: ["Moss", "L"], sku: "THROW-MOSS-L", price: 9000, stock: 1 },
  ];
  const base = { name: "Linen throw", description: "Soft", category: categories[0]._id, sku: "THROW", price: 7000, options };
  const create = (changes) => call("post", "/admin/products", { token: ctx.admin, body: { ...base, variants, ...changes } });
  await create({ variants: variants.map((v, i) => (i === 1 ? { ...v, sku: "THROW-OAT-S" } : v)) }).expect(422); // the same SKU twice
  await create({ variants: variants.map((v, i) => (i === 1 ? { ...v, sku: "MUG-1" } : v)) }).expect(422); // another product's SKU
  await create({ variants: variants.map((v, i) => (i === 1 ? { ...v, values: ["Oat", "XL"] } : v)) }).expect(422); // not one of the choices
  await create({ variants: variants.map((v, i) => (i === 1 ? { ...v, values: ["Oat", "S"] } : v)) }).expect(422); // listed twice
  const made = await create().expect(201);
  const id = made.body.product._id;
  const byLabel = Object.fromEntries(made.body.product.variants.map((v) => [v.values.join("/"), v]));
  assert.equal(made.body.product.stock, 6, "the product's stock is its combinations' total");
  assert.equal(await InventoryMovement.countDocuments({ product: id, type: "initial", variant: { $ne: null } }), 3);

  const card = (await call("get", "/products?q=throw").expect(200)).body.products[0];
  assert.equal(card.hasOptions, true);
  assert.equal(card.priceFrom, 7000);
  assert.equal(card.variants, undefined);
  assert.equal((await call("get", `/products/${id}`).expect(200)).body.product.variants.length, 4);

  // The cart needs a combination, and prices and stock are the combination's own.
  const quote = async (items) => (await call("post", "/cart/quote", { body: { items } }).expect(200)).body.quote;
  let q = await quote([{ product: id, quantity: 1 }]);
  assert.equal(q.lines.length, 0);
  assert.equal(q.issues[0].code, "CHOOSE_OPTION");
  q = await quote([{ product: id, variant: new mongoose.Types.ObjectId().toString(), quantity: 1 }]);
  assert.equal(q.issues[0].code, "UNAVAILABLE");
  q = await quote([{ product: id, variant: byLabel["Moss/L"]._id, quantity: 2 }, { product: ctx.mug, variant: byLabel["Moss/L"]._id, quantity: 1 }]);
  assert.deepEqual(q.issues.map((i) => i.code).sort(), ["LOW_STOCK", "UNAVAILABLE"]); // a mug has no options to choose
  assert.equal(q.lines[0].unitPrice, 9000);
  assert.equal(q.lines[0].variantLabel, "Moss / L");

  const bought = await buy({ token: ctx.customer, items: [{ product: id, variant: byLabel["Moss/L"]._id, quantity: 1 }] });
  assert.equal(bought.status, 201);
  const item = (await Order.findById(bought.body.order.id)).items[0];
  assert.deepEqual([item.sku, item.variantLabel, item.unitPrice], ["THROW-MOSS-L", "Moss / L", 9000]);
  const variantStock = async (label) => (await Product.findById(id)).variants.id(byLabel[label]._id).stock;
  assert.equal(await variantStock("Moss/L"), 0);
  assert.equal(await stockOf(id), 5);
  assert.equal((await buy({ token: ctx.customer, items: [{ product: id, variant: byLabel["Moss/L"]._id, quantity: 1 }] })).status, 409);
  await call("post", `/orders/${bought.body.order.id}/cancel`, { token: ctx.customer }).expect(200);
  assert.equal(await variantStock("Moss/L"), 1, "cancelling puts it back into its own combination");

  // A return goes back into the combination that was bought.
  const placed = await buy({ token: ctx.customer, items: [{ product: id, variant: byLabel["Oat/S"]._id, quantity: 2 }] });
  assert.equal(placed.status, 201);
  const { order } = placed.body;
  for (const status of ["processing", "shipped", "delivered"]) {
    await call("patch", `/admin/orders/${order.id}/status`, { token: ctx.admin, body: { status, tracking: { carrier: "DHL", number: "9" } } }).expect(200);
  }
  const orderItem = (await Order.findById(order.id)).items[0]._id;
  const ret = await call("post", "/returns", { token: ctx.customer, body: { orderId: order.id, items: [{ orderItem, quantity: 1 }], reason: "changed_mind" } }).expect(201);
  await call("patch", `/admin/returns/${ret.body.return._id}`, { token: ctx.admin, body: { status: "approved" } }).expect(200);
  await call("patch", `/admin/returns/${ret.body.return._id}`, { token: ctx.admin, body: { status: "received", restock: true } }).expect(200);
  assert.equal(await variantStock("Oat/S"), 2);

  // Stock changes name their combination.
  const adjust = (body) => call("post", `/admin/inventory/${id}/adjust`, { token: ctx.admin, body: { type: "restock", ...body } });
  await adjust({ change: 4 }).expect(422);
  await adjust({ change: 4, variant: byLabel["Oat/L"]._id }).expect(200);
  await call("post", `/admin/inventory/${ctx.mug}/adjust`, { token: ctx.admin, body: { type: "restock", change: 1, variant: byLabel["Oat/L"]._id } }).expect(422);
  assert.equal(await variantStock("Oat/L"), 4);
  const fresh = await Product.findById(id);
  assert.equal(fresh.stock, fresh.variants.reduce((sum, v) => sum + v.stock, 0));
  const [sum] = await InventoryMovement.aggregate([{ $match: { product: fresh._id } }, { $group: { _id: null, total: { $sum: "$change" } } }]);
  assert.equal(sum.total, fresh.stock, "movements add up to the stock level");

  // Editing keeps each combination's stock; one with stock can't be deleted; options can't go on a product that has stock without them.
  const saved = fresh.variants.map((v) => ({ _id: String(v._id), values: v.values, sku: v.sku, price: v.price, image: v.image }));
  const update = (body) => call("patch", `/admin/products/${id}`, { token: ctx.admin, body });
  await update({ options, variants: saved.filter((v) => v.sku !== "THROW-OAT-S") }).expect(422);
  await update({ options, variants: saved.map((v) => (v.sku === "THROW-OAT-L" ? { ...v, price: 8000, stock: 999 } : v)) }).expect(200);
  const after = await Product.findById(id);
  assert.equal(after.variants.id(byLabel["Oat/L"]._id).price, 8000);
  assert.equal(after.variants.id(byLabel["Oat/L"]._id).stock, 4, "stock is changed only through Inventory");
  await call("patch", `/admin/products/${ctx.mug}`, { token: ctx.admin, body: { options: [{ name: "Colour", values: ["Blue"] }], variants: [{ values: ["Blue"], sku: "MUG-1-BLUE" }] } }).expect(422);

  // A signed-in cart keeps the combination.
  const items = [{ product: id, variant: byLabel["Moss/S"]._id, quantity: 2 }, { product: id, variant: byLabel["Oat/S"]._id, quantity: 1 }];
  await call("put", "/cart", { token: ctx.customer, body: { items } }).expect(200);
  const cart = (await call("get", "/cart", { token: ctx.customer }).expect(200)).body.items;
  assert.deepEqual(cart.map((i) => [String(i.variant), i.quantity]), items.map((i) => [i.variant, i.quantity]));
  await call("put", "/cart", { token: ctx.customer, body: { items: [] } }).expect(200);
});

test("the rating filter keeps products rated at least that many stars", { skip }, async () => {
  const { body } = await call("get", "/products?minRating=4").expect(200);
  assert.ok(body.products.some((p) => p._id === ctx.mug));
  assert.ok(body.products.every((p) => p.ratingAverage >= 4));
  await call("get", "/products?minRating=6").expect(422);
});

test("back-in-stock emails: asked for once, sent once, and only when it is really back", { skip }, async () => {
  const [mug] = await Product.create([{ name: "Rare bowl", slug: "rare-bowl", description: "Rare.", price: 900, sku: "RARE-1", category: (await Product.findById(ctx.mug)).category, specs: [{ label: "Size", value: "12 cm" }] }]);
  const ask = (body, token) => call("post", `/products/${mug._id}/stock-alert`, { body, token });
  await ask({ email: "not an address" }).expect(422);
  await ask({}).expect(422);
  await ask({ email: "Wait@Example.com" }).expect(201);
  await ask({ email: "wait@example.com" }).expect(201);
  await ask({ email: "someone-else@example.com" }, ctx.customer).expect(201); // a signed-in customer uses their own address
  assert.deepEqual((await StockAlert.find().sort({ email: 1 }).lean()).map((a) => a.email).includes("someone-else@example.com"), false);
  assert.equal(await StockAlert.countDocuments(), 2);
  assert.equal(await sendStockAlerts(), 0, "still sold out");

  await Product.updateOne({ _id: mug._id }, { $set: { stock: 3 } });
  const sent = await Promise.all([sendStockAlerts(), sendStockAlerts()]);
  assert.equal(sent[0] + sent[1], 2, "two runs at once still write once to each person");
  assert.equal(await StockAlert.countDocuments(), 0);
  assert.equal(await Notification.countDocuments({ audience: "user", type: "stock" }), 1);
  await ask({ email: "wait@example.com" }).expect(409); // it can simply be ordered

  const byId = await call("get", `/products?ids=${mug._id},${ctx.mug}`).expect(200);
  assert.equal(byId.body.products.length, 2);
  assert.equal(byId.body.products.find((p) => p.slug === "rare-bowl").specs[0].value, "12 cm");
  await call("get", "/products?ids=nonsense").expect(422);
  await Product.updateOne({ _id: mug._id }, { $set: { isArchived: true } });
  assert.equal((await call("get", `/products?ids=${mug._id}`).expect(200)).body.products.length, 0);
});

test("staff: access changes apply at once, and the last super admin is protected", { skip }, async () => {
  const created = await call("post", "/admin/staff", { token: ctx.admin, body: { name: "Sam", email: "sam@example.com", role: "manager" } }).expect(201);
  const boss = await User.findOne({ email: "boss@example.com" });
  await call("patch", `/admin/staff/${boss._id}`, { token: ctx.admin, body: { role: "manager" } }).expect(409);
  const before = (await User.findById(created.body.staff._id)).tokenVersion;
  await call("patch", `/admin/staff/${created.body.staff._id}`, { token: ctx.admin, body: { role: "order_staff" } }).expect(200);
  assert.equal((await User.findById(created.body.staff._id)).tokenVersion, before + 1);
  await call("patch", `/admin/customers/${created.body.staff._id}`, { token: ctx.admin, body: { isActive: false } }).expect(404);
});

test("reports, exports, settings and the audit log", { skip }, async () => {
  const dash = await call("get", "/admin/dashboard?days=7", { token: ctx.admin }).expect(200);
  assert.ok(dash.body.revenue.total > 0);
  assert.equal(dash.body.revenue.series.reduce((s, d) => s + d.revenue, 0), dash.body.revenue.total);
  assert.ok((await call("get", "/admin/reports?days=7", { token: ctx.admin }).expect(200)).body.topProducts.length);
  const csv = await call("get", "/admin/reports/orders.csv?days=7", { token: ctx.admin }).expect(200);
  assert.match(csv.text, /"Order","Date"/);
  await call("patch", "/admin/settings", { token: ctx.admin, body: { storeName: "Shelf" } }).expect(200);
  assert.equal((await call("get", "/settings")).body.settings.storeName, "Shelf");
  for (const path of ["/admin/orders?q=ada", "/admin/customers?q=ada", "/admin/payments", "/admin/returns", "/admin/inventory/movements", "/admin/reviews", "/admin/audit-logs", "/admin/staff", "/admin/coupons", "/notifications"]) {
    await call("get", path, { token: ctx.admin }).expect(200);
  }
  assert.ok(await AuditLog.exists({ action: "refund.create" }));
  await assert.rejects(AuditLog.deleteMany({}), /cannot be changed/);
});

test("delivery methods: express costs its own fee, is checked on the server, and is kept on the order", { skip }, async () => {
  const settings = (body) => call("patch", "/admin/settings", { token: ctx.admin, body });
  await settings({ standardMinDays: 6, standardMaxDays: 4 }).expect(422);
  await settings({ delivery: "fast" }).expect(200); // unknown fields are ignored
  await settings({ expressEnabled: true, expressFee: 1500, expressMinDays: 1, expressMaxDays: 2 }).expect(200);
  assert.equal((await call("get", "/settings")).body.settings.expressEnabled, true);

  const items = [{ product: ctx.mug, quantity: 1 }];
  await call("post", "/cart/quote", { body: { items, delivery: "teleport" } }).expect(422);
  const { quote } = (await call("post", "/cart/quote", { body: { items, delivery: "express" } }).expect(200)).body;
  assert.deepEqual([quote.delivery, quote.shippingFee], ["express", 1500]);
  assert.deepEqual(quote.deliveryOptions.map((o) => o.id), ["standard", "express"]);

  const order = (body) => call("post", "/orders", { token: ctx.customer, body: { items, paymentMethod: "cod", shippingAddress: address, idempotencyKey: newKey(), ...body } });
  const placed = await order({ delivery: "express", expectedTotal: quote.total }).expect(201);
  const saved = await Order.findById(placed.body.order.id).lean();
  assert.deepEqual([saved.deliveryMethod, saved.shippingFee, saved.deliveryDays.min, saved.deliveryDays.max], ["express", 1500, 1, 2]);
  await order({ expectedTotal: quote.total }).expect(409); // the standard price differs, so the old total is refused

  await settings({ expressEnabled: false }).expect(200);
  await order({ delivery: "express", expectedTotal: quote.total }).expect(409); // no longer offered
  await call("post", `/orders/${placed.body.order.id}/cancel`, { token: ctx.customer }).expect(200);
});

test("timed sales: today's price everywhere, the bigger cut wins, and orders keep the price they were placed at", { skip }, async () => {
  const DAY = 86_400_000;
  const at = (offset) => new Date(Date.now() + offset).toISOString();
  const sale = (body) => call("post", "/admin/timed-sales", { token: ctx.admin, body: { startsAt: at(-DAY), endsAt: at(DAY), ...body } });
  const shown = async (slug) => (await call("get", `/products/${slug}`).expect(200)).body.product;
  const mug = await Product.findById(ctx.mug).lean();
  assert.deepEqual([mug.price, (await Product.findById(ctx.rare).lean()).price], [600, 5000]); // as earlier tests left them

  await sale({ name: "Backwards", percentOff: 20, startsAt: at(DAY), endsAt: at(-DAY) }).expect(422);
  await sale({ name: "Too much", percentOff: 95 }).expect(422);
  await sale({ name: "Nothing chosen", percentOff: 20, appliesTo: "categories", categories: [] }).expect(422);

  await sale({ name: "Later", percentOff: 50, startsAt: at(DAY), endsAt: at(2 * DAY) }).expect(201);
  assert.equal((await shown("blue-mug")).price, 600, "a sale that hasn't started changes nothing");

  // 25% off $6 is $4.50, rounded to the nearest whole dollar: $5. The database filters round the same way.
  const mugWeek = await sale({ name: "Mug week", percentOff: 25, appliesTo: "categories", categories: [String(mug.category)] }).expect(201);
  const blue = await shown("blue-mug");
  assert.deepEqual([blue.price, blue.compareAtPrice, blue.sale.name, blue.sale.percentOff], [500, 600, "Mug week", 25]);
  const list = (query) => call("get", `/products?q=mug&${query}`).expect(200).then((r) => r.body.products);
  assert.deepEqual((await list("sort=price-asc")).map((p) => [p.name, p.price]), [["Blue mug", 500], ["Rare mug", 3800]]);
  assert.equal((await list("onSale=true")).length, 2);
  assert.deepEqual((await list("maxPrice=500")).map((p) => p.name), ["Blue mug"]);
  assert.equal((await list("minPrice=501&maxPrice=600")).length, 0, "its regular price no longer counts");

  await sale({ name: "Rare deal", percentOff: 40, appliesTo: "products", products: [ctx.rare] }).expect(201);
  assert.equal((await shown("rare-mug")).price, 3000, "the bigger cut wins, they don't add up");
  assert.equal((await shown("blue-mug")).price, 500);

  const items = [{ product: ctx.mug, quantity: 1 }];
  assert.equal((await call("post", "/cart/quote", { body: { items } }).expect(200)).body.quote.lines[0].unitPrice, 500);
  const placed = await buy({ token: ctx.customer, items });
  assert.equal(placed.status, 201, JSON.stringify(placed.body));
  const orderId = placed.body.order.id;

  await call("patch", `/admin/timed-sales/${mugWeek.body.sale._id}`, { token: ctx.admin, body: { isActive: false } }).expect(200);
  const after = await shown("blue-mug");
  assert.deepEqual([after.price, after.compareAtPrice ?? null, after.sale], [600, null, undefined]);
  assert.equal((await Order.findById(orderId).lean()).items[0].unitPrice, 500, "the order keeps its price");

  const { sales } = (await call("get", "/admin/timed-sales", { token: ctx.admin }).expect(200)).body;
  assert.equal(sales.length, 3);
  for (const s of sales) await call("delete", `/admin/timed-sales/${s._id}`, { token: ctx.admin }).expect(200);
  await call("get", "/admin/timed-sales", { token: ctx.customer }).expect(403);
  await call("post", `/orders/${orderId}/cancel`, { token: ctx.customer }).expect(200);
});

test("invoices carry the business details from the settings", { skip }, async () => {
  await call("patch", "/admin/settings", { token: ctx.admin, body: { businessAddress: "1 Mall Road\nLahore", taxNumber: "NTN-1234567" } }).expect(200);
  const order = await Order.findOne().lean();
  const { seller } = (await call("get", `/admin/orders/${order._id}`, { token: ctx.admin }).expect(200)).body;
  const { storeName } = await Settings.findById("store").lean();
  assert.deepEqual([seller.businessAddress, seller.taxNumber, seller.storeName], ["1 Mall Road\nLahore", "NTN-1234567", storeName]);
  await call("patch", "/admin/settings", { token: ctx.admin, body: { taxNumber: "x".repeat(41) } }).expect(422);
});

test("search engines and link previews: product pages carry their own tags and details, and the sitemap lists what is for sale", { skip }, async () => {
  const { useTemplate } = await import("../../src/services/seoService.js");
  useTemplate(`<html><head>\n<!-- page:start -->\n<title>Ledge</title>\n<!-- page:end -->\n</head><body><div id="root"></div></body></html>`);
  const mug = await Product.findById(ctx.mug).populate("category").lean();
  const { storeName } = await Settings.findById("store").lean();

  const page = await request(app).get(`/products/${mug.slug}`).expect(200).expect("Content-Type", /html/);
  assert.ok(page.text.includes(`<title>${mug.name} - ${storeName}</title>`));
  assert.ok(page.text.includes(`<link rel="canonical" href="http://localhost:5173/products/${mug.slug}" />`));
  assert.ok(page.text.includes(`<meta property="og:image" content="${mug.images[0].url}" />`));
  assert.equal(page.headers["vercel-cdn-cache-control"], "max-age=300, stale-while-revalidate=86400");
  const [product, crumbs] = [...page.text.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  assert.equal(product["@type"], "Product");
  assert.deepEqual([product.name, product.sku, product.offers.price, product.offers.priceCurrency], [mug.name, mug.sku, (mug.price / 100).toFixed(2), "USD"]);
  assert.equal(product.offers.availability, `https://schema.org/${mug.stock > 0 ? "InStock" : "OutOfStock"}`);
  assert.deepEqual(crumbs.itemListElement.map((c) => c.name), ["Shop", mug.category.name, mug.name]);

  await request(app).get("/products/no-such-thing").expect(404).expect(/noindex/);
  await request(app).get("/products?q=mug").expect(200).expect(/noindex/); // search results stay out of search engines
  const all = await request(app).get("/products").expect(200);
  assert.ok(all.text.includes('<link rel="canonical" href="http://localhost:5173/products" />'));
  const category = await request(app).get(`/products?category=${mug.category.slug}`).expect(200);
  assert.ok(category.text.includes(`<title>${mug.category.name} - ${storeName}</title>`));
  assert.ok(category.text.includes(`href="http://localhost:5173/products?category=${mug.category.slug}"`));

  const hidden = await Product.findOne({ isActive: false }).lean() || (await Product.create({ name: "Hidden lamp", slug: "hidden-lamp", description: "Not yet.", price: 900, sku: "HIDE-1", category: mug.category._id, isActive: false })).toObject();
  await request(app).get(`/products/${hidden.slug}`).expect(404);
  const map = await request(app).get("/sitemap.xml").expect(200).expect("Content-Type", /xml/);
  assert.ok(map.text.includes(`<loc>http://localhost:5173/products/${mug.slug}</loc>`));
  assert.ok(map.text.includes(`<loc>http://localhost:5173/products?category=${mug.category.slug}</loc>`));
  assert.ok(!map.text.includes(`/products/${hidden.slug}<`));

  // Catalogue answers may be kept briefly by the CDN; personal ones never.
  const list = await call("get", "/products?q=mug").expect(200);
  assert.equal(list.headers["vercel-cdn-cache-control"], "max-age=30, stale-while-revalidate=300");
  assert.equal(list.headers["cache-control"], "no-store");
  const missing = await call("get", "/products/no-such-thing").expect(404);
  assert.equal(missing.headers["vercel-cdn-cache-control"], undefined);
  const mine = await call("get", "/orders", { token: ctx.customer }).expect(200);
  assert.equal(mine.headers["vercel-cdn-cache-control"], undefined);
});

test("best sellers list only products that have really sold", { skip }, async () => {
  const { body } = await call("get", "/products?bestselling=true&sort=popular").expect(200);
  assert.ok(body.products.length > 0);
  const sold = await Product.find({ _id: { $in: body.products.map((p) => p._id) } }).select("soldCount").lean();
  assert.ok(sold.every((p) => p.soldCount >= 1));
  assert.equal(body.total, await Product.countDocuments({ isActive: true, isArchived: false, soldCount: { $gte: 1 } }));
});

test("newsletter: an address counts only once its owner confirms, and unsubscribing works from the link", { skip }, async () => {
  const signUp = () => call("post", "/newsletter", { body: { email: "Ada@Example.com" } }).expect(202);
  const first = await signUp();
  await call("post", "/newsletter", { body: { email: "not an email" } }).expect(422);
  let sub = await Subscriber.findOne({ email: "ada@example.com" });
  assert.equal(sub.status, "pending");
  const sentAt = sub.sentAt.getTime();
  assert.equal((await signUp()).body.message, first.body.message); // the same answer, and no second email straight away
  assert.equal((await Subscriber.findById(sub._id)).sentAt.getTime(), sentAt);

  // The emailed link carries a token whose hash is stored. Put a known one in its place.
  await Subscriber.updateOne({ _id: sub._id }, { tokenHash: hashToken("confirm-token-0123456789") });
  await call("post", "/newsletter/confirm", { body: { token: "wrong-token-0123456789ab" } }).expect(400);
  await call("post", "/newsletter/confirm", { body: { token: "confirm-token-0123456789" } }).expect(200);
  sub = await Subscriber.findById(sub._id);
  assert.equal(sub.status, "subscribed");
  assert.notEqual(sub.tokenHash, hashToken("confirm-token-0123456789")); // the confirmation link works once
  await call("post", "/newsletter/confirm", { body: { token: "confirm-token-0123456789" } }).expect(400);
  await signUp(); // already on the list: nothing changes
  assert.equal((await Subscriber.findById(sub._id)).status, "subscribed");

  await call("post", "/newsletter", { body: { email: "pending@example.com" } }).expect(202);
  const list = await call("get", "/admin/subscribers?status=subscribed", { token: ctx.admin }).expect(200);
  assert.deepEqual(list.body.subscribers.map((s) => s.email), ["ada@example.com"]);
  assert.equal(list.body.counts.pending, 1);
  const csv = await call("get", "/admin/subscribers.csv", { token: ctx.admin }).expect(200);
  assert.match(csv.text, /"ada@example.com"/);
  assert.doesNotMatch(csv.text, /pending@example.com/);
  await call("get", "/admin/subscribers", { token: ctx.customer }).expect(403);
  assert.ok(await AuditLog.exists({ action: "subscriber.export" }));

  await Subscriber.updateOne({ email: "pending@example.com" }, { tokenHash: hashToken("leave-token-0123456789ab") });
  await call("post", "/newsletter/unsubscribe", { body: { token: "leave-token-0123456789ab" } }).expect(200);
  assert.equal((await Subscriber.findOne({ email: "pending@example.com" })).status, "unsubscribed");
});

test("home page banner: shown only while on and within its dates, and links stay inside the store", { skip }, async () => {
  const save = (promo) => call("patch", "/admin/settings", { token: ctx.admin, body: { promo } });
  const shown = async () => (await call("get", "/settings").expect(200)).body.settings.promo;
  await save({ isActive: true, title: "" }).expect(422);
  await save({ isActive: true, title: "Sale", linkLabel: "Shop", linkUrl: "https://evil.example" }).expect(422);
  await save({ isActive: true, title: "Sale", linkLabel: "Shop", linkUrl: "//evil.example" }).expect(422);
  await save({ isActive: true, title: "Sale", linkLabel: "Shop" }).expect(422); // a button needs a link
  await save({ isActive: true, title: "Sale", startsAt: "2030-01-02T00:00:00.000Z", endsAt: "2030-01-01T00:00:00.000Z" }).expect(422);

  await save({ isActive: true, title: "Winter sale", text: "Up to 30% off lamps.", linkLabel: "Shop the sale", linkUrl: "/products?onSale=true", tone: "sage", startsAt: null, endsAt: null }).expect(200);
  assert.deepEqual(await shown(), { title: "Winter sale", text: "Up to 30% off lamps.", linkLabel: "Shop the sale", linkUrl: "/products?onSale=true", tone: "sage" });
  await save({ startsAt: new Date(Date.now() + 86_400_000).toISOString() }).expect(200); // other fields are kept
  assert.equal(await shown(), null);
  await save({ startsAt: null, endsAt: new Date(Date.now() - 86_400_000).toISOString() }).expect(200);
  assert.equal(await shown(), null);
  await save({ endsAt: null }).expect(200);
  assert.equal((await shown()).title, "Winter sale");
  await save({ isActive: false }).expect(200);
  assert.equal(await shown(), null);
  await call("patch", "/admin/settings", { token: ctx.customer, body: { promo: { isActive: true, title: "x" } } }).expect(403);
});

test("changing email needs the password and a code sent to the new address; signing out everywhere ends every login", { skip }, async () => {
  const user = await User.create({ name: "Grace", email: "grace@example.com", password: PASSWORD, isVerified: true });
  const login = (email) => call("post", "/auth/login", { body: { email, password: PASSWORD } });
  const here = (await login("grace@example.com").expect(200)).body.accessToken;
  const phone = (await login("grace@example.com").expect(200)).body.accessToken;

  const ask = (body) => call("post", "/account/email", { token: here, body });
  await ask({ email: "grace.new@example.com", password: "not-the-password" }).expect(422);
  await ask({ email: "Grace@example.com", password: PASSWORD }).expect(422); // already hers
  await ask({ email: "ada@example.com", password: PASSWORD }).expect(422); // someone else's
  await ask({ email: "grace.new@example.com", password: PASSWORD }).expect(200);
  assert.equal((await User.findById(user._id)).email, "grace@example.com", "nothing changes before the code");

  const code = await createEmailChange(user, "grace.new@example.com"); // the code from the email
  const confirm = (digits, token = here) => call("post", "/account/email/confirm", { token, body: { code: digits } });
  await confirm(code === "000000" ? "111111" : "000000").expect(422);
  const done = await confirm(code).expect(200);
  assert.deepEqual([done.body.user.email, done.body.user.isVerified], ["grace.new@example.com", true]);
  const now = done.body.accessToken; // this device is signed back in
  await call("get", "/auth/me", { token: here }).expect(401);
  await confirm(code, now).expect(422); // the code works once
  await call("get", "/auth/me", { token: phone }).expect(401); // the other device is signed out
  await login("grace@example.com").expect(401);
  await login("grace.new@example.com").expect(200);

  await call("get", "/auth/me", { token: now }).expect(200);
  await call("post", "/account/sign-out-everywhere", { token: now }).expect(200);
  await call("get", "/auth/me", { token: now }).expect(401);
  assert.equal(await Session.countDocuments({ user: user._id, revokedAt: null }), 0);
});

test("forgotten password: the same answer for any address, a link that works once, and every old login ends", { skip }, async () => {
  const user = await User.create({ name: "Bea", email: "bea@example.com", password: PASSWORD, isVerified: true });
  const login = (password) => call("post", "/auth/login", { body: { email: "bea@example.com", password } });
  const before = await login(PASSWORD).expect(200);
  const known = await call("post", "/auth/forgot-password", { body: { email: "bea@example.com" } }).expect(200);
  const unknown = await call("post", "/auth/forgot-password", { body: { email: "nobody@example.com" } }).expect(200);
  assert.deepEqual(known.body, unknown.body, "it must not reveal who has an account");

  const token = await createOneTimeToken(user, "reset-password");
  await call("post", "/auth/reset-password", { body: { token, password: "short" } }).expect(422);
  await call("post", "/auth/reset-password", { body: { token, password: "a brand new password" } }).expect(200);
  await call("post", "/auth/reset-password", { body: { token, password: "another new password" } }).expect(400); // once only
  await call("post", "/auth/reset-password", { body: { token: "x".repeat(64), password: "another new password" } }).expect(400);
  await call("get", "/auth/me", { token: before.body.accessToken }).expect(401);
  await login(PASSWORD).expect(401);
  await login("a brand new password").expect(200);
});

test("signing out ends the login on the server, not only in the browser", { skip }, async () => {
  const res = await call("post", "/auth/login", { body: { email: "bea@example.com", password: "a brand new password" } }).expect(200);
  const cookie = cookieOf(res);
  const out = () => request(app).post("/api/v1/auth/logout").set("Cookie", cookie);
  await out().expect(403); // only from the shop or the admin themselves
  await out().set("X-Client", "storefront").expect(200);
  await request(app).post("/api/v1/auth/refresh").set("X-Client", "storefront").set("Cookie", cookie).expect(401);
});

test("account: profile, password change, saved addresses, wishlist and the saved cart", { skip }, async () => {
  let token = (await call("post", "/auth/login", { body: { email: "bea@example.com", password: "a brand new password" } }).expect(200)).body.accessToken;
  const profile = await call("patch", "/account/profile", { token, body: { name: "Bea Buyer", phone: "+92 300 1234567" } }).expect(200);
  assert.deepEqual([profile.body.user.name, profile.body.user.phone], ["Bea Buyer", "+92 300 1234567"]);
  await call("patch", "/account/profile", { token, body: { name: "" } }).expect(422);
  await call("patch", "/account/profile", { token, body: { name: "Bea", role: "super_admin" } }).expect(200);
  assert.equal((await User.findOne({ email: "bea@example.com" })).role, "customer", "only the listed fields can change");

  await call("post", "/account/password", { token, body: { currentPassword: "wrong one", newPassword: "third password here" } }).expect(422);
  const changed = await call("post", "/account/password", { token, body: { currentPassword: "a brand new password", newPassword: "third password here" } }).expect(200);
  await call("get", "/auth/me", { token }).expect(401); // the old login ended
  token = changed.body.accessToken; // and this device was signed in again
  await call("get", "/auth/me", { token }).expect(200);

  const home = { ...address, label: "Home" };
  let list = (await call("post", "/account/addresses", { token, body: home }).expect(201)).body.addresses;
  assert.equal(list[0].isDefault, true, "the first address is the default");
  list = (await call("post", "/account/addresses", { token, body: { ...address, label: "Work", city: "Lahore", isDefault: true } }).expect(201)).body.addresses;
  assert.deepEqual(list.map((a) => [a.label, a.isDefault]), [["Home", false], ["Work", true]], "exactly one default");
  await call("post", "/account/addresses", { token, body: { ...address, phone: "call me" } }).expect(422);
  const [first, work] = list;
  list = (await call("put", `/account/addresses/${first._id}`, { token, body: { ...home, city: "Karachi" } }).expect(200)).body.addresses;
  assert.equal(list.find((a) => a.label === "Home").city, "Karachi");
  list = (await call("delete", `/account/addresses/${work._id}`, { token }).expect(200)).body.addresses;
  assert.deepEqual(list.map((a) => [a.label, a.isDefault]), [["Home", true]], "removing the default chooses another");
  await call("delete", `/account/addresses/${work._id}`, { token }).expect(404);
  // Another customer's address can't be reached through this account.
  await call("put", `/account/addresses/${first._id}`, { token: ctx.customer, body: home }).expect((r) => assert.ok([401, 404].includes(r.status)));

  await call("put", `/account/wishlist/${ctx.mug}`, { token }).expect(200);
  await call("put", `/account/wishlist/${ctx.mug}`, { token }).expect(200); // twice is still once
  await call("put", "/account/wishlist/64b000000000000000000009", { token }).expect(404);
  let wished = (await call("get", "/account/wishlist", { token }).expect(200)).body.products;
  assert.deepEqual(wished.map((p) => p._id), [ctx.mug]);
  await call("delete", `/account/wishlist/${ctx.mug}`, { token }).expect(200);
  wished = (await call("get", "/account/wishlist", { token }).expect(200)).body.products;
  assert.equal(wished.length, 0);

  // A guest's cart joins the saved one when they sign in; doing it twice doesn't double anything.
  await call("put", "/cart", { token, body: { items: [{ product: ctx.mug, quantity: 2 }] } }).expect(200);
  const guest = { items: [{ product: ctx.mug, quantity: 1 }, { product: ctx.rare, quantity: 1 }] };
  await call("post", "/cart/merge", { token, body: guest }).expect(200);
  const merged = (await call("post", "/cart/merge", { token, body: guest }).expect(200)).body.items;
  assert.deepEqual(merged.map((i) => [String(i.product), i.quantity]).sort(), [[ctx.mug, 2], [ctx.rare, 1]].sort());
  const saved = (await call("get", "/cart", { token }).expect(200)).body.items;
  assert.equal(saved.length, 2);
  await call("get", "/cart").expect(401);
});

test("messages: staff can write to one customer or all of them, and the contact form reaches staff", { skip }, async () => {
  const bea = await User.findOne({ email: "bea@example.com" });
  const token = (await call("post", "/auth/login", { body: { email: "bea@example.com", password: "third password here" } }).expect(200)).body.accessToken;
  await call("post", "/admin/messages", { token, body: { title: "Hi", body: "Hello" } }).expect(403); // a customer's login is no use in the admin
  await call("post", "/admin/messages", { token: ctx.admin, body: { customer: String(bea._id), title: "Your sofa", body: "It ships tomorrow." } }).expect(201);
  await call("post", "/admin/messages", { token: ctx.admin, body: { customer: "64b000000000000000000009", title: "x", body: "y" } }).expect(404);
  await call("post", "/admin/messages", { token: ctx.admin, body: { title: "Winter sale", body: "20% off lamps this week." } }).expect(201);

  let inbox = (await call("get", "/notifications", { token }).expect(200)).body;
  const titles = inbox.notifications.map((n) => n.title);
  assert.ok(titles.includes("Your sofa") && titles.includes("Winter sale"));
  assert.ok(inbox.unread >= 2);
  const other = (await call("get", "/notifications", { token: ctx.customer }).expect(200)).body.notifications.map((n) => n.title);
  assert.ok(!other.includes("Your sofa"), "a message to one customer reaches only them");
  assert.ok(other.includes("Winter sale"));
  await call("post", "/notifications/read", { token }).expect(200);
  inbox = (await call("get", "/notifications", { token }).expect(200)).body;
  assert.equal(inbox.unread, 0);
  assert.ok(inbox.notifications.every((n) => n.isRead));

  await call("post", "/contact", { body: { name: "Cal", email: "cal@example.com", message: "" } }).expect(422);
  await call("post", "/contact", { body: { name: "Cal", email: "cal@example.com", message: "Do you deliver to Multan?" } }).expect(201);
  const staffInbox = (await call("get", "/notifications", { token: ctx.admin }).expect(200)).body.notifications;
  assert.ok(staffInbox.some((n) => n.title === "Message from Cal" && n.body.includes("Multan")));
  const customerInbox = (await call("get", "/notifications", { token }).expect(200)).body.notifications;
  assert.ok(!customerInbox.some((n) => n.title === "Message from Cal"), "customers never see staff messages");
});

test("a customer can export their data and delete the account; orders keep their record", { skip }, async () => {
  const exported = await call("get", "/account/export", { token: ctx.customer }).expect(200);
  assert.ok(exported.body.orders.length >= 2);
  const remove = () => call("post", "/account/delete", { token: ctx.customer, body: { password: PASSWORD } });
  await remove().expect(409); // one order is still open
  const open = await Order.findOne({ user: ctx.customerId, status: "confirmed" });
  await call("post", `/orders/${open._id}/cancel`, { token: ctx.customer }).expect(200);
  await remove().expect(200);
  await call("get", "/auth/me", { token: ctx.customer }).expect(401);
  assert.equal(await User.countDocuments({ email: "ada@example.com" }), 0);
  assert.equal(await Subscriber.countDocuments({ email: "ada@example.com" }), 0); // off the newsletter too
  assert.ok(await Order.exists({ user: ctx.customerId }));
});
