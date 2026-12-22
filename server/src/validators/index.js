import { SALE_SCOPES } from "../models/Sale.js";
import { body, param, query } from "express-validator";
import { GRANTABLE_PERMISSIONS, STAFF_ROLES } from "../config/permissions.js";
import { CATEGORY_COLORS } from "../models/Category.js";
import { PROMO_TONES } from "../models/Settings.js";
import { ORDER_STATUSES } from "../utils/orderStatus.js";
import { DELIVERY_METHODS } from "../utils/pricing.js";

// --- Building blocks -------------------------------------------------------

const MAX_MONEY = 1_000_000_000;

/** Requires a real string. Arrays and objects are refused before any other check runs. */
const text = (chain, label, { min = 1, max = 200 } = {}) =>
  chain
    .isString().withMessage(`${label} is required.`).bail()
    .trim()
    .isLength({ min }).withMessage(min > 1 ? `${label} needs at least ${min} characters.` : `${label} is required.`).bail()
    .isLength({ max }).withMessage(`${label} can have at most ${max} characters.`);
const optionalText = (chain, label, max = 200) => text(chain.optional(), label, { min: 0, max });

const objectId = (chain, label = "ID") =>
  chain.custom((v) => typeof v === "string" && /^[a-f\d]{24}$/i.test(v)).withMessage(`${label} isn't valid.`);
const integer = (chain, label, { min = 0, max = MAX_MONEY } = {}) =>
  chain.custom((v) => Number.isInteger(v) && v >= min && v <= max).withMessage(`${label} must be a whole number from ${min} to ${max}.`);
const nullableInteger = (chain, label, range = {}) => {
  const { min = 0, max = MAX_MONEY } = range;
  return chain
    .optional()
    .custom((v) => v === null || (Number.isInteger(v) && v >= min && v <= max))
    .withMessage(`${label} must be empty or a whole number from ${min} to ${max}.`);
};
const boolean = (chain, label) => chain.custom((v) => typeof v === "boolean").withMessage(`${label} must be true or false.`);
const oneOf = (chain, label, values) => chain.isString().bail().isIn(values).withMessage(`Choose a valid ${label}.`);
const nullableDate = (chain, label) =>
  chain
    .optional()
    .custom((v) => v === null || (typeof v === "string" && !Number.isNaN(Date.parse(v))))
    .withMessage(`${label} isn't a valid date.`)
    .customSanitizer((v) => (v ? new Date(v) : null));

const email = (chain) => chain.isString().bail().trim().toLowerCase().isLength({ max: 254 }).isEmail().withMessage("Enter a valid email address.");
// bcrypt reads only the first 72 bytes, so anything longer would give a false sense of strength.
const newPassword = (chain) =>
  chain
    .isString().withMessage("Choose a password.").bail()
    .isLength({ min: 10 }).withMessage("Use at least 10 characters.").bail()
    .custom((v) => Buffer.byteLength(v) <= 72).withMessage("Use at most 72 characters.");
const currentPassword = (chain) => chain.isString().bail().isLength({ min: 1, max: 200 }).withMessage("Enter your password.");
const token = () => body("token").isString().bail().isLength({ min: 20, max: 100 }).withMessage("This link isn't valid.");

/** Accepts https addresses, plus files served from this API's own /media folder. */
export const isSafeImageUrl = (value) => {
  if (typeof value !== "string" || value.length > 500) return false;
  if (/^\/media\/[\w./-]+$/.test(value) && !value.includes("..")) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};
const isHttpsUrl = (value) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

const address = (prefix = "") => [
  text(body(`${prefix}fullName`), "Full name", { max: 80 }),
  text(body(`${prefix}phone`), "Phone number", { min: 6, max: 25 }).matches(/^[+()\d\s-]+$/).withMessage("Enter a valid phone number."),
  text(body(`${prefix}address`), "Street address", { max: 200 }),
  text(body(`${prefix}city`), "City", { max: 80 }),
  optionalText(body(`${prefix}postalCode`), "Postal code", 20),
  text(body(`${prefix}country`), "Country", { max: 60 }),
];

const cartItems = (min = 0) => [
  body("items").isArray({ min, max: 50 }).withMessage(min ? "Your cart is empty." : "Your cart isn't valid."),
  objectId(body("items.*.product"), "Product"),
  body("items.*.variant").optional({ values: "null" }).custom((v) => typeof v === "string" && /^[a-f\d]{24}$/i.test(v)).withMessage("Option isn't valid."),
  integer(body("items.*.quantity"), "Quantity", { min: 1, max: 99 }),
];
const couponCode = () => optionalText(body("couponCode"), "Code", 30);

export const id = objectId(param("id"));
export const page = [
  query("page").optional().isInt({ min: 1, max: 10_000 }).toInt(),
  query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
];
export const search = optionalText(query("q"), "Search", 80);

// --- Authentication --------------------------------------------------------

export const register = [text(body("name"), "Name", { max: 80 }), email(body("email")), newPassword(body("password"))];
export const login = [email(body("email")), currentPassword(body("password"))];
export const emailOnly = [email(body("email"))];
export const tokenOnly = [token()];
export const emailCode = [email(body("email")), body("code").isString().bail().trim().matches(/^\d{6}$/).withMessage("Enter the 6 digits from the email.")];
export const resetPassword = [token(), newPassword(body("password"))];
export const mfaVerify = [
  body("mfaToken").isString().bail().isLength({ min: 20, max: 1000 }),
  text(body("code"), "Code", { min: 6, max: 20 }),
];

// --- Account ---------------------------------------------------------------

export const profile = [text(body("name"), "Name", { max: 80 }), optionalText(body("phone"), "Phone number", 25)];
export const changePassword = [currentPassword(body("currentPassword")), newPassword(body("newPassword"))];
export const deleteAccount = [body("password").optional().isString().isLength({ max: 200 })];
export const changeEmail = [email(body("email")), body("password").optional().isString().isLength({ max: 200 })];
export const emailChangeCode = [body("code").isString().bail().trim().matches(/^\d{6}$/).withMessage("Enter the 6 digits from the email.")];
export const savedAddress = [...address(), optionalText(body("label"), "Label", 30), boolean(body("isDefault").optional(), "Default")];
export const wishlistItem = [objectId(param("productId"), "Product")];

// --- Shopping --------------------------------------------------------------

const MAX_IDS = 50;
export const productList = [
  ...page,
  search,
  query("ids")
    .optional()
    .custom((v) => typeof v === "string" && v.split(",").length <= MAX_IDS && v.split(",").every((one) => /^[a-f\d]{24}$/i.test(one)))
    .withMessage(`Ask for at most ${MAX_IDS} products by ID.`)
    .customSanitizer((v) => (typeof v === "string" ? v.split(",") : v)),
  optionalText(query("category"), "Category", 80),
  query("minPrice").optional().isInt({ min: 0, max: MAX_MONEY }).toInt(),
  query("maxPrice").optional().isInt({ min: 0, max: MAX_MONEY }).toInt(),
  query("inStock").optional().isIn(["true"]),
  query("onSale").optional().isIn(["true"]),
  query("featured").optional().isIn(["true"]),
  query("bestselling").optional().isIn(["true"]),
  query("minRating").optional().isInt({ min: 1, max: 5 }).toInt(),
  query("sort").optional().isIn(["newest", "price-asc", "price-desc", "popular", "rating"]),
];
export const productKey = [text(param("key"), "Product", { max: 90 })];
export const review = [
  id,
  integer(body("rating"), "Rating", { min: 1, max: 5 }),
  optionalText(body("comment"), "Review", 2000),
];
export const stockAlert = [id, email(body("email").optional())];
export const cart = cartItems();
const delivery = () => oneOf(body("delivery").optional(), "delivery", DELIVERY_METHODS);
export const quote = [...cartItems(), couponCode(), delivery()];
export const createOrder = [
  ...cartItems(1),
  delivery(),
  email(body("email").optional()),
  ...address("shippingAddress."),
  couponCode(),
  oneOf(body("paymentMethod"), "payment method", ["cod", "stripe"]),
  integer(body("expectedTotal"), "Total"),
  text(body("idempotencyKey"), "Checkout key", { min: 16, max: 64 }).matches(/^[\w-]+$/),
  optionalText(body("note"), "Note", 500),
];
export const trackOrder = [text(body("orderNumber"), "Order number", { min: 6, max: 20 }).toUpperCase(), email(body("email"))];
export const payOrder = [objectId(body("orderId"), "Order")];
export const requestReturn = [
  objectId(body("orderId"), "Order"),
  body("items").isArray({ min: 1, max: 50 }).withMessage("Choose at least one item to return."),
  objectId(body("items.*.orderItem"), "Item"),
  integer(body("items.*.quantity"), "Quantity", { min: 1, max: 99 }),
  oneOf(body("reason"), "reason", ["damaged", "wrong_item", "not_as_described", "changed_mind", "other"]),
  optionalText(body("details"), "Details", 1000),
];
export const newsletter = [email(body("email"))];
export const contact = [
  text(body("name"), "Name", { max: 80 }),
  email(body("email")),
  text(body("message"), "Message", { min: 10, max: 2000 }),
];

// --- Admin -----------------------------------------------------------------

const productFields = (required) => {
  const f = (name) => (required ? body(name) : body(name).optional());
  return [
    text(f("name"), "Name", { max: 120 }),
    optionalText(body("slug"), "Web address", 80),
    text(f("description"), "Description", { max: 5000 }),
    integer(f("price"), "Price"),
    nullableInteger(body("compareAtPrice"), "Compare-at price"),
    text(f("sku"), "SKU", { max: 40 }).matches(/^[\w-]+$/).withMessage("Use only letters, numbers, - and _ in the SKU."),
    objectId(f("category"), "Category"),
    body("images").optional().isArray({ max: 8 }).withMessage("Add at most 8 images."),
    body("images.*.url").custom(isSafeImageUrl).withMessage("Image addresses must start with https://."),
    optionalText(body("images.*.alt"), "Image description", 160),
    optionalText(body("images.*.publicId"), "Image ID", 200),
    body("specs").optional().isArray({ max: 12 }).withMessage("Add at most 12 specifications."),
    text(body("specs.*.label"), "Specification name", { max: 40 }),
    text(body("specs.*.value"), "Specification", { max: 160 }),
    integer(body("lowStockThreshold").optional(), "Low-stock level", { max: 100_000 }),
    boolean(body("isFeatured").optional(), "Featured"),
    boolean(body("isActive").optional(), "Published"),
    body("options").optional().isArray({ max: 2 }).withMessage("Add at most two options, such as Colour and Size."),
    text(body("options.*.name"), "Option name", { max: 20 }),
    body("options.*.values").isArray({ min: 1, max: 20 }).withMessage("Give each option between 1 and 20 choices."),
    text(body("options.*.values.*"), "Choice", { max: 30 }),
    body("variants").optional().isArray({ max: 100 }).withMessage("A product can have at most 100 combinations."),
    objectId(body("variants.*._id").optional(), "Option"),
    body("variants.*.values").isArray({ min: 1, max: 2 }).withMessage("Each combination needs one choice per option."),
    text(body("variants.*.values.*"), "Choice", { max: 30 }),
    text(body("variants.*.sku"), "SKU", { max: 40 }).matches(/^[\w-]+$/).withMessage("Use only letters, numbers, - and _ in the SKU."),
    nullableInteger(body("variants.*.price"), "Price"),
    nullableInteger(body("variants.*.image"), "Picture", { max: 7 }),
  ];
};
export const createProduct = [
  ...productFields(true),
  integer(body("stock").optional(), "Stock", { max: 1_000_000 }),
  integer(body("variants.*.stock").optional(), "Stock", { max: 1_000_000 }),
];
export const updateProduct = [id, ...productFields(false)];
export const adminProductList = [
  ...page,
  search,
  objectId(query("category").optional(), "Category"),
  query("status").optional().isIn(["published", "draft", "archived"]),
  query("stock").optional().isIn(["low", "out"]),
];

const categoryFields = (required) => [
  text(required ? body("name") : body("name").optional(), "Name", { max: 60 }),
  optionalText(body("description"), "Description", 300),
  body("parent").optional().custom((v) => v === null || /^[a-f\d]{24}$/i.test(v)).withMessage("Choose a valid parent category."),
  oneOf(body("color").optional(), "colour", CATEGORY_COLORS),
  integer(body("sortOrder").optional(), "Sort order", { max: 1000 }),
  boolean(body("isActive").optional(), "Visible"),
];
export const createCategory = categoryFields(true);
export const updateCategory = [id, ...categoryFields(false)];

export const adjustStock = [
  id,
  objectId(body("variant").optional(), "Option"),
  body("change").custom((v) => Number.isInteger(v) && v !== 0 && Math.abs(v) <= 100_000).withMessage("Enter how many units to add or remove."),
  oneOf(body("type"), "reason", ["restock", "correction", "damage"]),
  optionalText(body("note"), "Note", 300),
];
export const movementList = [...page, objectId(query("product").optional(), "Product")];

export const orderList = [
  ...page,
  search,
  query("status").optional().isIn(ORDER_STATUSES),
  query("paymentStatus").optional().isIn(["pending", "paid", "failed", "partially_refunded", "refunded"]),
];
export const orderStatus = [
  id,
  oneOf(body("status"), "status", ORDER_STATUSES),
  optionalText(body("note"), "Note", 300),
  optionalText(body("tracking.carrier"), "Carrier", 60),
  optionalText(body("tracking.number"), "Tracking number", 80),
  body("tracking.url").optional({ values: "falsy" }).custom(isHttpsUrl).withMessage("Tracking links must start with https://."),
];
export const refund = [
  id,
  integer(body("amount"), "Amount", { min: 1 }),
  text(body("reason"), "Reason", { max: 300 }),
  text(body("key"), "Refund key", { min: 16, max: 64 }).matches(/^[\w-]+$/),
];
export const paymentList = [
  ...page,
  query("status").optional().isIn(["pending", "paid", "failed", "partially_refunded", "refunded"]),
  query("provider").optional().isIn(["cod", "stripe"]),
];

export const returnList = [...page, query("status").optional().isIn(["requested", "approved", "rejected", "received", "refunded"])];
export const returnStatus = [
  id,
  oneOf(body("status"), "status", ["approved", "rejected", "received", "refunded"]),
  optionalText(body("staffNote"), "Note", 500),
  boolean(body("restock").optional(), "Restock"),
];

export const userList = [...page, search, query("status").optional().isIn(["active", "disabled"])];
export const subscriberList = [...page, search, query("status").optional().isIn(["pending", "subscribed", "unsubscribed"])];
export const updateCustomer = [
  id,
  text(body("name").optional(), "Name", { max: 80 }),
  optionalText(body("phone"), "Phone number", 25),
  boolean(body("isActive").optional(), "Active"),
];

const couponFields = (required) => {
  const f = (name) => (required ? body(name) : body(name).optional());
  return [
    oneOf(f("type"), "discount type", ["percent", "fixed"]),
    integer(f("value"), "Discount", { min: 1 }),
    integer(body("minSubtotal").optional(), "Minimum order"),
    nullableInteger(body("maxDiscount"), "Largest discount", { min: 1 }),
    nullableInteger(body("usageLimit"), "Total uses", { min: 1 }),
    nullableInteger(body("perCustomerLimit"), "Uses per customer", { min: 1 }),
    nullableDate(body("startsAt"), "Start date"),
    nullableDate(body("expiresAt"), "End date"),
    boolean(body("isActive").optional(), "Active"),
  ];
};
export const createCoupon = [
  text(body("code"), "Code", { min: 3, max: 30 }).toUpperCase().matches(/^[A-Z0-9_-]+$/).withMessage("Use only letters, numbers, - and _ in the code."),
  ...couponFields(true),
];
export const updateCoupon = [id, ...couponFields(false)];

const saleFields = (required) => {
  const f = (name) => (required ? body(name) : body(name).optional());
  const day = (name, label) => f(name).custom((v) => typeof v === "string" && !Number.isNaN(Date.parse(v))).withMessage(`Choose the ${label}.`).customSanitizer((v) => new Date(v));
  return [
    text(f("name"), "Name", { max: 60 }),
    integer(f("percentOff"), "Percent off", { min: 1, max: 90 }),
    day("startsAt", "first day"),
    day("endsAt", "last day"),
    oneOf(body("appliesTo").optional(), "set of products", SALE_SCOPES),
    body("categories").optional().isArray({ max: 50 }).withMessage("Choose at most 50 categories."),
    objectId(body("categories.*"), "Category"),
    body("products").optional().isArray({ max: 200 }).withMessage("Choose at most 200 products."),
    objectId(body("products.*"), "Product"),
    boolean(body("isActive").optional(), "Active"),
  ];
};
export const createSale = saleFields(true);
export const updateSale = [id, ...saleFields(false)];

export const reviewVisibility = [id, boolean(body("isHidden"), "Hidden")];
export const message = [
  objectId(body("customer").optional(), "Customer"),
  text(body("title"), "Title", { max: 140 }),
  text(body("body"), "Message", { max: 2000 }),
];

const extraPermissions = [
  body("permissions").optional().isArray({ max: 50 }),
  body("permissions.*").isIn(GRANTABLE_PERMISSIONS).withMessage("That permission can't be granted."),
];
export const createStaff = [
  text(body("name"), "Name", { max: 80 }),
  email(body("email")),
  oneOf(body("role"), "role", STAFF_ROLES),
  ...extraPermissions,
];
export const updateStaff = [
  id,
  text(body("name").optional(), "Name", { max: 80 }),
  oneOf(body("role").optional(), "role", STAFF_ROLES),
  boolean(body("isActive").optional(), "Active"),
  ...extraPermissions,
];

export const settings = [
  text(body("storeName").optional(), "Store name", { max: 40 }),
  optionalText(body("supportEmail"), "Support email", 254).custom((v) => v === "" || /^\S+@\S+\.\S+$/.test(v)).withMessage("Enter a valid email address."),
  optionalText(body("announcement"), "Announcement", 140),
  optionalText(body("businessAddress"), "Business address", 300),
  optionalText(body("taxNumber"), "Tax registration number", 40),
  integer(body("shippingFee").optional(), "Shipping fee"),
  integer(body("freeShippingThreshold").optional(), "Free shipping from"),
  ...["standardMinDays", "standardMaxDays", "expressMinDays", "expressMaxDays"].map((name) => integer(body(name).optional(), "Working days", { max: 60 })),
  boolean(body("expressEnabled").optional(), "Express delivery"),
  integer(body("expressFee").optional(), "Express fee"),
  integer(body("taxRateBps").optional(), "Tax rate", { max: 10_000 }),
  integer(body("returnWindowDays").optional(), "Return window", { max: 365 }),
  boolean(body("codEnabled").optional(), "Cash on delivery"),
  boolean(body("promo.isActive").optional(), "Show the banner"),
  optionalText(body("promo.title"), "Headline", 80),
  optionalText(body("promo.text"), "Text", 200),
  optionalText(body("promo.linkLabel"), "Button text", 30),
  optionalText(body("promo.linkUrl"), "Button link", 200)
    .custom((v) => v === "" || /^\/(?![/\\])\S*$/.test(v))
    .withMessage("Use a page of this store. Its link starts with /."),
  oneOf(body("promo.tone").optional(), "colour", PROMO_TONES),
  nullableDate(body("promo.startsAt"), "First day"),
  nullableDate(body("promo.endsAt"), "Last day"),
];

export const range = [query("days").optional().isIn(["7", "30", "90", "365"]).toInt()];
export const auditList = [...page, optionalText(query("action"), "Action", 60)];
