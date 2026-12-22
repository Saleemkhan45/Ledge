import { Router } from "express";
import * as account from "../controllers/accountController.js";
import * as catalog from "../controllers/catalogController.js";
import * as newsletter from "../controllers/newsletterController.js";
import * as shop from "../controllers/shopController.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { alertLimiter, checkoutLimiter, emailLimiter, lookupLimiter, loginLimiter } from "../middleware/security.js";
import { validate } from "../middleware/validate.js";
import * as v from "../validators/index.js";

const router = Router();

/**
 * These answers are the same for every visitor, so Vercel's CDN may keep a successful one for 30 seconds and spare the
 * database (browsers still don't keep them). Checkout always prices the cart again, so a price changed in that time is never charged.
 */
const shared = (req, res, next) => {
  const json = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode === 200) res.setHeader("Vercel-CDN-Cache-Control", "max-age=30, stale-while-revalidate=300");
    return json(body);
  };
  next();
};

// Open to everyone
router.get("/settings", shared, catalog.publicSettings);
router.get("/categories", shared, catalog.listCategories);
router.get("/products", shared, validate(v.productList), catalog.listProducts);
router.get("/products/:key", shared, validate(v.productKey), catalog.getProduct);
router.post("/contact", emailLimiter, validate(v.contact), catalog.contact);
router.post("/newsletter", emailLimiter, validate(v.newsletter), newsletter.subscribe);
router.post("/newsletter/confirm", lookupLimiter, validate(v.tokenOnly), newsletter.confirm);
router.post("/newsletter/unsubscribe", lookupLimiter, validate(v.tokenOnly), newsletter.unsubscribe);

// Guests and customers
router.post("/products/:id/stock-alert", alertLimiter, optionalAuth, validate(v.stockAlert), catalog.requestStockAlert);
router.post("/cart/quote", optionalAuth, validate(v.quote), shop.quoteCart);
router.post("/orders", checkoutLimiter, optionalAuth, validate(v.createOrder), shop.createOrder);
router.post("/orders/track", lookupLimiter, validate(v.trackOrder), shop.trackOrder);

// Customers
router.post("/products/:id/reviews", requireAuth, validate(v.review), catalog.submitReview);

router.get("/cart", requireAuth, shop.getCart);
router.put("/cart", requireAuth, validate(v.cart), shop.replaceCart);
router.post("/cart/merge", requireAuth, validate(v.cart), shop.mergeCart);

router.get("/orders", requireAuth, validate(v.page), shop.listMyOrders);
router.get("/orders/:id", requireAuth, validate(v.id), shop.getMyOrder);
router.post("/orders/:id/cancel", requireAuth, validate(v.id), shop.cancelMyOrder);
router.post("/payments/create", checkoutLimiter, requireAuth, validate(v.payOrder), shop.payOrder);

router.get("/returns", requireAuth, shop.listMyReturns);
router.post("/returns", requireAuth, validate(v.requestReturn), shop.createReturn);

router.get("/notifications", requireAuth, account.listNotifications);
router.post("/notifications/read", requireAuth, account.markNotificationsRead);

router.patch("/account/profile", requireAuth, validate(v.profile), account.updateProfile);
router.post("/account/password", loginLimiter, requireAuth, validate(v.changePassword), account.changePassword);
router.get("/account/export", requireAuth, account.exportData);
router.post("/account/email", emailLimiter, requireAuth, validate(v.changeEmail), account.requestEmailChange);
router.post("/account/email/confirm", loginLimiter, requireAuth, validate(v.emailChangeCode), account.confirmEmailChange);
router.post("/account/sign-out-everywhere", requireAuth, account.signOutEverywhere);
router.post("/account/delete", loginLimiter, requireAuth, validate(v.deleteAccount), account.deleteAccount);
router.post("/account/addresses", requireAuth, validate(v.savedAddress), account.addAddress);
router.put("/account/addresses/:id", requireAuth, validate(v.id, v.savedAddress), account.updateAddress);
router.delete("/account/addresses/:id", requireAuth, validate(v.id), account.removeAddress);
router.get("/account/wishlist", requireAuth, account.getWishlist);
router.put("/account/wishlist/:productId", requireAuth, validate(v.wishlistItem), account.addToWishlist);
router.delete("/account/wishlist/:productId", requireAuth, validate(v.wishlistItem), account.removeFromWishlist);

export default router;
