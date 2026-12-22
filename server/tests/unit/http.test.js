// Checks everything the API refuses before it would touch the database.
import "../setup.js";
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import request from "supertest";
import mongoose from "mongoose";

mongoose.set("bufferCommands", false); // any stray database call fails at once
const { default: app } = await import("../../src/app.js");
const { default: User } = await import("../../src/models/User.js");
const { ROLE_PERMISSIONS } = await import("../../src/config/permissions.js");
const { signAccessToken, signMfaToken } = await import("../../src/services/tokenService.js");

const api = request(app);
const ID = "64b000000000000000000001";
const makeUser = (over = {}) => new User({ _id: ID, name: "Test", email: "t@example.com", role: "customer", ...over });

/** Runs fn with User.findById answering with this user. */
async function as(user, fn) {
  const stub = mock.method(User, "findById", () => Promise.resolve(user));
  try {
    return await fn();
  } finally {
    stub.mock.restore();
  }
}
const bearer = (user, audience = "admin") => ["Authorization", `Bearer ${signAccessToken(user, audience, "fam")}`];

test("unknown addresses answer in JSON with security headers", async () => {
  const res = await api.get("/api/v1/nope").expect(404);
  assert.equal(res.body.code, "NOT_FOUND");
  assert.ok(res.headers["content-security-policy"]);
  assert.equal(res.headers["x-powered-by"], undefined);
});

test("CORS allows only the two known apps", async () => {
  const good = await api.get("/api/v1/nope").set("Origin", "http://localhost:5174");
  assert.equal(good.headers["access-control-allow-origin"], "http://localhost:5174");
  const bad = await api.get("/api/v1/nope").set("Origin", "https://evil.example");
  assert.equal(bad.headers["access-control-allow-origin"], undefined);
});

test("cookie routes refuse requests from other sites", async () => {
  await api.post("/api/v1/auth/refresh").expect(403);
  await api.post("/api/v1/auth/refresh").set("X-Client", "storefront").set("Origin", "https://evil.example").expect(403);
  await api.post("/api/v1/auth/refresh").set("X-Client", "admin").set("Origin", "http://localhost:5173").expect(403);
  const ok = await api.post("/api/v1/auth/refresh").set("X-Client", "storefront").set("Origin", "http://localhost:5173").expect(401);
  assert.equal(ok.body.code, "UNAUTHENTICATED");
});

test("database operators in the body are refused", async () => {
  const res = await api.post("/api/v1/auth/login").send({ email: { $gt: "" }, password: { $gt: "" } }).expect(400);
  assert.equal(res.body.code, "BAD_INPUT");
  await api.post("/api/v1/auth/login").send({ email: ["a@b.com"], password: "x" }).expect(422);
});

test("sign-up reports each invalid field", async () => {
  const res = await api.post("/api/v1/auth/register").send({ name: "", email: "nope", password: "short" }).expect(422);
  assert.deepEqual(res.body.details.map((d) => d.field).sort(), ["email", "name", "password"]);
});

test("checkout refuses bad quantities and unknown payment methods", async () => {
  const res = await api
    .post("/api/v1/orders")
    .send({ items: [{ product: ID, quantity: -1 }], email: "a@b.com", paymentMethod: "free", expectedTotal: 0, idempotencyKey: "k".repeat(20), shippingAddress: {} })
    .expect(422);
  const fields = res.body.details.map((d) => d.field);
  assert.ok(fields.includes("items[0].quantity"));
  assert.ok(fields.includes("paymentMethod"));
  assert.ok(fields.includes("shippingAddress.city"));
});

test("webhooks without a valid Stripe signature are refused", async () => {
  const res = await api.post("/api/v1/payments/webhook").set("Content-Type", "application/json").set("Stripe-Signature", "t=1,v1=bad").send("{}").expect(400);
  assert.equal(res.body.code, "BAD_SIGNATURE");
});

test("malformed JSON gets a clear answer", async () => {
  const res = await api.post("/api/v1/auth/login").set("Content-Type", "application/json").send("{oops").expect(400);
  assert.equal(res.body.code, "BAD_JSON");
});

test("protected routes need a valid token", async () => {
  await api.get("/api/v1/orders").expect(401);
  await api.get("/api/v1/admin/dashboard").expect(401);
  await api.get("/api/v1/orders").set("Authorization", "Bearer made.up.token").expect(401);
});

test("a token from the password step alone opens nothing", async () => {
  const user = makeUser({ role: "super_admin" });
  await as(user, () => api.get("/api/v1/auth/me").set("Authorization", `Bearer ${signMfaToken(user)}`).expect(401));
});

test("a staff member's storefront session can't reach the admin API", async () => {
  const user = makeUser({ role: "super_admin" });
  await as(user, () => api.get("/api/v1/admin/staff").set(...bearer(user, "storefront")).expect(403));
});

test("customers can't reach the admin API, even with an admin-audience token", async () => {
  const user = makeUser();
  await as(user, () => api.get("/api/v1/admin/products").set(...bearer(user)).expect(403));
});

test("disabled accounts and outdated tokens stop working at once", async () => {
  const user = makeUser({ role: "manager" });
  const header = bearer(user);
  user.isActive = false;
  await as(user, () => api.get("/api/v1/auth/me").set(...header).expect(401));
  user.isActive = true;
  user.tokenVersion = 1;
  await as(user, () => api.get("/api/v1/auth/me").set(...header).expect(401));
});

test("each role is refused exactly the routes it has no permission for", async () => {
  // Invalid input makes an allowed request stop at 422 instead of reaching the database.
  const routes = [
    ["get", "/dashboard?days=1", "dashboard.read"],
    ["get", "/reports?days=1", "reports.read"],
    ["get", "/products?page=0", "products.read"],
    ["post", "/products", "products.create"],
    ["patch", "/products/bad", "products.update"],
    ["delete", "/products/bad", "products.delete"],
    ["post", "/categories", "categories.manage"],
    ["post", "/inventory/bad/adjust", "inventory.adjust"],
    ["get", "/orders?page=0", "orders.read"],
    ["patch", "/orders/bad/status", "orders.update"],
    ["post", "/orders/bad/refund", "refunds.create"],
    ["get", "/payments?page=0", "payments.read"],
    ["patch", "/returns/bad", "returns.update"],
    ["get", "/customers?page=0", "customers.read"],
    ["patch", "/customers/bad", "customers.update"],
    ["post", "/coupons", "coupons.manage"],
    ["patch", "/reviews/bad", "reviews.moderate"],
    ["post", "/messages", "notifications.send"],
    ["post", "/staff", "staff.manage"],
    ["patch", "/settings", "settings.manage"],
    ["get", "/audit-logs?page=0", "audit.read"],
  ];
  for (const role of ["super_admin", "manager", "inventory_staff", "order_staff", "support_staff"]) {
    const user = makeUser({ role });
    await as(user, async () => {
      for (const [method, path, permission] of routes) {
        const body = path === "/settings" ? { shippingFee: -1 } : {};
        const res = await api[method](`/api/v1/admin${path}`).set(...bearer(user)).send(method === "get" ? undefined : body);
        assert.equal(res.status, ROLE_PERMISSIONS[role].includes(permission) ? 422 : 403, `${role} ${method} ${path}`);
      }
    });
  }
});

test("uploads that only pretend to be images are refused", async () => {
  const user = makeUser({ role: "manager" });
  await as(user, async () => {
    const res = await api.post("/api/v1/admin/products/images").set(...bearer(user)).attach("images", Buffer.from("<script>alert(1)</script>"), { filename: "a.png", contentType: "image/png" }).expect(400);
    assert.match(res.body.message, /JPEG, PNG and WebP/);
  });
});
