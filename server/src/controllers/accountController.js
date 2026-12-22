import Cart from "../models/Cart.js";
import Notification from "../models/Notification.js";
import OneTimeToken from "../models/OneTimeToken.js";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import Return from "../models/Return.js";
import Review from "../models/Review.js";
import StockAlert from "../models/StockAlert.js";
import Subscriber from "../models/Subscriber.js";
import User from "../models/User.js";
import AppError, { notFound } from "../utils/AppError.js";
import { isStaff } from "../config/permissions.js";
import { CARD_FIELDS, toCard } from "./catalogController.js";
import { liveSales } from "../services/saleService.js";
import { visibleTo } from "../services/notificationService.js";
import { emails } from "../services/emailService.js";
import { clearCookie, createEmailChange, emailFromChangeCode, revokeAll, startSession } from "../services/tokenService.js";
import { publicUser } from "./authController.js";

export async function updateProfile(req, res) {
  req.user.set(req.valid.body);
  await req.user.save();
  res.json({ success: true, user: publicUser(req.user) });
}

export async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select("+password");
  if (!user.password) throw new AppError(409, "You sign in with Google. Use “Forgot password” to add a password.", "NO_PASSWORD");
  if (!(await user.checkPassword(req.valid.body.currentPassword))) {
    throw new AppError(422, "Your current password is incorrect.", "VALIDATION", [{ field: "currentPassword", message: "Your current password is incorrect." }]);
  }
  user.password = req.valid.body.newPassword;
  await revokeAll(user); // signs out every device
  await user.save();
  const accessToken = await startSession(res, user, req.audience); // and signs this one back in
  res.json({ success: true, accessToken, user: publicUser(user) });
}

const wrongPassword = (field = "password") =>
  new AppError(422, "Your password is incorrect.", "VALIDATION", [{ field, message: "Your password is incorrect." }]);
const emailTaken = () =>
  new AppError(422, "Another account uses this email address.", "VALIDATION", [{ field: "email", message: "Another account uses this email address." }]);

/** Step one of an email change: the password proves who is asking, a code to the new address proves it's theirs. */
export async function requestEmailChange(req, res) {
  const { email, password } = req.valid.body;
  if (isStaff(req.user)) throw new AppError(403, "Staff email addresses are changed by an administrator.", "FORBIDDEN");
  const user = await User.findById(req.user._id).select("+password");
  if (user.password && !(await user.checkPassword(password || ""))) throw wrongPassword();
  if (email === user.email) throw new AppError(422, "This is already your email address.", "VALIDATION", [{ field: "email", message: "This is already your email address." }]);
  if (await User.exists({ email })) throw emailTaken();
  const code = await createEmailChange(user, email);
  emails.changeEmail(user, email, code);
  res.json({ success: true, message: `We sent a code to ${email}.` });
}

/** Step two: the new address takes over, every other device is signed out and the old address is told. */
export async function confirmEmailChange(req, res) {
  const user = await User.findById(req.user._id);
  const email = await emailFromChangeCode(user, req.valid.body.code);
  if (await User.exists({ email })) throw emailTaken(); // someone signed up with it in the meantime
  const previous = user.email;
  user.set({ email, isVerified: true });
  await revokeAll(user);
  try {
    await user.save();
  } catch (error) {
    if (error.code === 11000) throw emailTaken();
    throw error;
  }
  emails.emailChanged({ name: user.name, email: previous }, email);
  const accessToken = await startSession(res, user, req.audience);
  res.json({ success: true, accessToken, user: publicUser(user) });
}

/** For a lost phone or a shared computer: ends every login of this account, this one included. */
export async function signOutEverywhere(req, res) {
  const user = await User.findById(req.user._id);
  await revokeAll(user);
  await user.save();
  clearCookie(res, req.audience);
  res.json({ success: true });
}

// --- Addresses ---

const setDefault = (user, address) => user.addresses.forEach((a) => (a.isDefault = a === address));

export async function addAddress(req, res) {
  const { user } = req;
  if (user.addresses.length >= 10) throw new AppError(409, "You can save up to 10 addresses. Remove one first.", "LIMIT");
  user.addresses.push(req.valid.body);
  const added = user.addresses.at(-1);
  if (added.isDefault || user.addresses.length === 1) setDefault(user, added);
  await user.save();
  res.status(201).json({ success: true, addresses: user.addresses });
}

export async function updateAddress(req, res) {
  const address = req.user.addresses.id(req.valid.params.id);
  if (!address) throw notFound("Address");
  const wasDefault = address.isDefault;
  address.set(req.valid.body);
  if (address.isDefault) setDefault(req.user, address);
  else address.isDefault = wasDefault; // there is always one default; choose another to change it
  await req.user.save();
  res.json({ success: true, addresses: req.user.addresses });
}

export async function removeAddress(req, res) {
  const { user } = req;
  const address = user.addresses.id(req.valid.params.id);
  if (!address) throw notFound("Address");
  const wasDefault = address.isDefault;
  address.deleteOne();
  if (wasDefault && user.addresses.length) setDefault(user, user.addresses[0]);
  await user.save();
  res.json({ success: true, addresses: user.addresses });
}

// --- Wishlist ---

export async function getWishlist(req, res) {
  const products = await Product.find({ _id: { $in: req.user.wishlist }, isActive: true, isArchived: false })
    .select(CARD_FIELDS)
    .populate("category", "name slug color")
    .lean();
  const sales = await liveSales();
  res.json({ success: true, products: products.map((row) => toCard(row, sales)) });
}

export async function addToWishlist(req, res) {
  const { productId } = req.valid.params;
  if (!(await Product.exists({ _id: productId, isActive: true, isArchived: false }))) throw notFound("Product");
  if (req.user.wishlist.length >= 200) throw new AppError(409, "Your wishlist is full.", "LIMIT");
  const user = await User.findByIdAndUpdate(req.user._id, { $addToSet: { wishlist: productId } }, { returnDocument: "after" });
  res.json({ success: true, wishlist: user.wishlist });
}

export async function removeFromWishlist(req, res) {
  const user = await User.findByIdAndUpdate(req.user._id, { $pull: { wishlist: req.valid.params.productId } }, { returnDocument: "after" });
  res.json({ success: true, wishlist: user.wishlist });
}

// --- Privacy ---

export async function exportData(req, res) {
  const { user } = req;
  const [orders, returns, reviews, cart, stockAlerts, newsletter] = await Promise.all([
    Order.find({ user: user._id }).select("-__v -payment").lean(),
    Return.find({ user: user._id }).select("-__v").lean(),
    Review.find({ user: user._id }).select("-__v").lean(),
    Cart.findOne({ user: user._id }).select("items").lean(),
    StockAlert.find({ email: user.email }).select("product createdAt -_id").lean(),
    Subscriber.findOne({ email: user.email }).select("status confirmedAt unsubscribedAt createdAt -_id").lean(),
  ]);
  res.setHeader("Content-Disposition", 'attachment; filename="my-data.json"');
  res.json({
    exportedAt: new Date(),
    profile: { name: user.name, email: user.email, phone: user.phone, createdAt: user.createdAt, addresses: user.addresses, wishlist: user.wishlist },
    orders,
    returns,
    reviews,
    cart: cart?.items || [],
    stockAlerts,
    newsletter,
  });
}

/** Removes personal data from the account. Orders stay, because tax and warranty rules need them. */
export async function deleteAccount(req, res) {
  if (isStaff(req.user)) throw new AppError(403, "Staff accounts are removed by an administrator.", "FORBIDDEN");
  const user = await User.findById(req.user._id).select("+password");
  if (user.password && !(await user.checkPassword(req.valid.body.password || ""))) {
    throw new AppError(422, "Your password is incorrect.", "VALIDATION", [{ field: "password", message: "Your password is incorrect." }]);
  }
  const open = await Order.exists({ user: user._id, status: { $in: ["pending", "confirmed", "processing", "shipped"] } });
  if (open) throw new AppError(409, "You still have an open order. Delete your account once it is delivered or cancelled.", "OPEN_ORDER");

  const { email } = user;
  await revokeAll(user);
  user.set({
    name: "Deleted customer",
    email: `deleted-${user._id}@deleted.invalid`,
    password: undefined,
    phone: "",
    avatar: "",
    identities: undefined,
    addresses: [],
    wishlist: [],
    isActive: false,
    deletedAt: new Date(),
  });
  await user.save();
  await Promise.all([
    Cart.deleteOne({ user: user._id }),
    OneTimeToken.deleteMany({ user: user._id }),
    StockAlert.deleteMany({ email }),
    Subscriber.deleteOne({ email }),
    Notification.deleteMany({ audience: "user", user: user._id }),
    Review.updateMany({ user: user._id }, { $set: { authorName: "Former customer" } }),
  ]);
  clearCookie(res, "storefront");
  res.json({ success: true, message: "Your account is deleted." });
}

// --- Notifications (used by both apps; what is visible depends on which one is asking) ---

export async function listNotifications(req, res) {
  const filter = visibleTo(req.user, req.audience);
  const [rows, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(50).lean(),
    Notification.countDocuments({ ...filter, readBy: { $ne: req.user._id } }),
  ]);
  const mine = String(req.user._id);
  res.json({
    success: true,
    unread,
    notifications: rows.map(({ readBy, permission: _p, ...row }) => ({ ...row, isRead: readBy.some((id) => String(id) === mine) })),
  });
}

export async function markNotificationsRead(req, res) {
  await Notification.updateMany(
    { ...visibleTo(req.user, req.audience), readBy: { $ne: req.user._id } },
    { $addToSet: { readBy: req.user._id } }
  );
  res.json({ success: true });
}
