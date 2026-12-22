import { Router } from "express";
import * as catalog from "../controllers/adminCatalogController.js";
import * as orders from "../controllers/adminOrderController.js";
import * as people from "../controllers/adminPeopleController.js";
import * as reports from "../controllers/reportController.js";
import { requireAuth, requirePermission as allow, requireStaff } from "../middleware/auth.js";
import { uploadImages } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";
import * as v from "../validators/index.js";

const router = Router();

// Everything below needs a staff account signed in through the admin login. Each route then names its permission.
router.use(requireAuth, requireStaff);

router.get("/dashboard", allow("dashboard.read"), validate(v.range), reports.dashboard);
router.get("/reports", allow("reports.read"), validate(v.range), reports.reports);
router.get("/reports/orders.csv", allow("reports.read"), validate(v.range), reports.exportOrders);

router.get("/products", allow("products.read"), validate(v.adminProductList), catalog.listProducts);
router.post("/products", allow("products.create"), validate(v.createProduct), catalog.createProduct);
router.post("/products/images", allow("products.update"), uploadImages, catalog.uploadProductImages);
router.get("/products/:id", allow("products.read"), validate(v.id), catalog.getProduct);
router.patch("/products/:id", allow("products.update"), validate(v.updateProduct), catalog.updateProduct);
router.delete("/products/:id", allow("products.delete"), validate(v.id), catalog.setArchived);
router.post("/products/:id/restore", allow("products.delete"), validate(v.id), catalog.setArchived);

router.get("/categories", allow("products.read"), catalog.listCategories);
router.post("/categories", allow("categories.manage"), validate(v.createCategory), catalog.createCategory);
router.patch("/categories/:id", allow("categories.manage"), validate(v.updateCategory), catalog.updateCategory);
router.delete("/categories/:id", allow("categories.manage"), validate(v.id), catalog.deleteCategory);

router.get("/inventory/movements", allow("inventory.read"), validate(v.movementList), catalog.listMovements);
router.post("/inventory/:id/adjust", allow("inventory.adjust"), validate(v.adjustStock), catalog.adjustStock);

router.get("/orders", allow("orders.read"), validate(v.orderList), orders.listOrders);
router.get("/orders/:id", allow("orders.read"), validate(v.id), orders.getOrder);
router.patch("/orders/:id/status", allow("orders.update"), validate(v.orderStatus), orders.updateStatus);
router.post("/orders/:id/refund", allow("refunds.create"), validate(v.refund), orders.refundOrder);
router.get("/payments", allow("payments.read"), validate(v.paymentList), orders.listPayments);

router.get("/returns", allow("returns.read"), validate(v.returnList), orders.listReturns);
router.get("/returns/:id", allow("returns.read"), validate(v.id), orders.getReturn);
router.patch("/returns/:id", allow("returns.update"), validate(v.returnStatus), orders.updateReturnStatus);

router.get("/subscribers", allow("customers.read"), validate(v.subscriberList), people.listSubscribers);
router.get("/subscribers.csv", allow("customers.read"), people.exportSubscribers);
router.get("/customers", allow("customers.read"), validate(v.userList), people.listCustomers);
router.get("/customers/:id", allow("customers.read"), validate(v.id), people.getCustomer);
router.patch("/customers/:id", allow("customers.update"), validate(v.updateCustomer), people.updateCustomer);

router.get("/coupons", allow("coupons.read"), catalog.listCoupons);
router.post("/coupons", allow("coupons.manage"), validate(v.createCoupon), catalog.createCoupon);
router.patch("/coupons/:id", allow("coupons.manage"), validate(v.updateCoupon), catalog.updateCoupon);
router.delete("/coupons/:id", allow("coupons.manage"), validate(v.id), catalog.deleteCoupon);
router.get("/timed-sales", allow("coupons.read"), catalog.listSales);
router.post("/timed-sales", allow("coupons.manage"), validate(v.createSale), catalog.createSale);
router.patch("/timed-sales/:id", allow("coupons.manage"), validate(v.updateSale), catalog.updateSale);
router.delete("/timed-sales/:id", allow("coupons.manage"), validate(v.id), catalog.deleteSale);

router.get("/reviews", allow("reviews.moderate"), validate(v.page), catalog.listReviews);
router.patch("/reviews/:id", allow("reviews.moderate"), validate(v.reviewVisibility), catalog.setReviewVisibility);

router.post("/messages", allow("notifications.send"), validate(v.message), people.sendMessage);

router.get("/staff", allow("staff.manage"), people.listStaff);
router.post("/staff", allow("staff.manage"), validate(v.createStaff), people.createStaff);
router.patch("/staff/:id", allow("staff.manage"), validate(v.updateStaff), people.updateStaff);
router.post("/staff/:id/invite", allow("staff.manage"), validate(v.id), people.resendInvite);
router.post("/staff/:id/reset-mfa", allow("staff.manage"), validate(v.id), people.resetMfa);

router.get("/settings", allow("settings.manage"), people.readSettings);
router.patch("/settings", allow("settings.manage"), validate(v.settings), people.updateSettings);
router.get("/audit-logs", allow("audit.read"), validate(v.auditList), people.listAuditLogs);

export default router;
