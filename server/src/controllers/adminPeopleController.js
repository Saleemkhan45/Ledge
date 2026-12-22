import AuditLog from "../models/AuditLog.js";
import Notification from "../models/Notification.js";
import Order from "../models/Order.js";
import Subscriber from "../models/Subscriber.js";
import User from "../models/User.js";
import Settings, { getSettings } from "../models/Settings.js";
import AppError, { notFound } from "../utils/AppError.js";
import { GRANTABLE_PERMISSIONS, ROLE_PERMISSIONS, STAFF_ROLES } from "../config/permissions.js";
import { env, features } from "../config/env.js";
import { withTransaction } from "../config/db.js";
import { csvCell, escapeRegex, pageMeta, paging } from "../utils/format.js";
import { audit, diff } from "../services/auditService.js";
import { emails } from "../services/emailService.js";
import { createOneTimeToken, revokeAll } from "../services/tokenService.js";

// --- Newsletter ---

export async function listSubscribers(req, res) {
  const { q, status, ...rest } = req.valid.query;
  const p = paging(rest);
  const filter = {};
  if (status) filter.status = status;
  if (q) filter.email = new RegExp(escapeRegex(q), "i");
  const [subscribers, total, counts] = await Promise.all([
    Subscriber.find(filter).select("email status confirmedAt unsubscribedAt createdAt").sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
    Subscriber.countDocuments(filter),
    Subscriber.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  res.json({ success: true, subscribers, counts: Object.fromEntries(counts.map((c) => [c._id, c.count])), ...pageMeta(p, total) });
}

/** Only confirmed addresses, for importing into an email service. */
export async function exportSubscribers(req, res) {
  await audit(req, "subscriber.export", { entity: "Subscriber", summary: "Confirmed newsletter subscribers" });
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="newsletter-subscribers.csv"');
  const row = (cells) => `${cells.map(csvCell).join(",")}\r\n`;
  res.write(`\uFEFF${row(["Email", "Confirmed"])}`);
  for await (const s of Subscriber.find({ status: "subscribed" }).sort({ confirmedAt: 1 }).lean().cursor()) res.write(row([s.email, s.confirmedAt?.toISOString() || ""]));
  res.end();
}

// --- Customers ---

export async function listCustomers(req, res) {
  const { q, status, ...rest } = req.valid.query;
  const p = paging(rest);
  const filter = { role: "customer", deletedAt: null };
  if (status) filter.isActive = status === "active";
  if (q) {
    const pattern = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ name: pattern }, { email: pattern }];
  }
  const [customers, total] = await Promise.all([
    User.find(filter).select("name email isActive isVerified createdAt").sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
    User.countDocuments(filter),
  ]);
  const stats = await Order.aggregate([
    { $match: { user: { $in: customers.map((c) => c._id) }, status: { $ne: "cancelled" } } },
    { $group: { _id: "$user", orders: { $sum: 1 }, spent: { $sum: "$total" } } },
  ]);
  const byId = new Map(stats.map((s) => [String(s._id), s]));
  res.json({
    success: true,
    customers: customers.map((c) => ({ ...c, orders: byId.get(String(c._id))?.orders || 0, spent: byId.get(String(c._id))?.spent || 0 })),
    ...pageMeta(p, total),
  });
}

export async function getCustomer(req, res) {
  const customer = await User.findOne({ _id: req.valid.params.id, role: "customer" }).select("name email phone isActive isVerified addresses createdAt").lean();
  if (!customer) throw notFound("Customer");
  const orders = await Order.find({ user: customer._id }).select("orderNumber total currency status paymentStatus createdAt").sort({ createdAt: -1 }).limit(20).lean();
  res.json({ success: true, customer, orders });
}

export async function updateCustomer(req, res) {
  // The role filter keeps this route from being used against staff accounts.
  const customer = await User.findOne({ _id: req.valid.params.id, role: "customer", deletedAt: null });
  if (!customer) throw notFound("Customer");
  const before = customer.toObject();
  customer.set(req.valid.body);
  if (before.isActive && !customer.isActive) await revokeAll(customer);
  await customer.save();
  await audit(req, "customer.update", {
    entity: "User",
    entityId: customer._id,
    summary: customer.email,
    changes: diff(before, customer.toObject(), ["name", "phone", "isActive"]),
  });
  res.json({ success: true });
}

export async function sendMessage(req, res) {
  const { customer, title, body } = req.valid.body;
  if (customer && !(await User.exists({ _id: customer, role: "customer", deletedAt: null }))) throw notFound("Customer");
  await Notification.create({ audience: customer ? "user" : "customers", user: customer, type: "message", title, body });
  await audit(req, "notification.send", { entity: customer ? "User" : "", entityId: customer || "", summary: `${customer ? "One customer" : "All customers"}: ${title}` });
  res.status(201).json({ success: true, message: "Message sent." });
}

// --- Staff ---

const staffView = (u) => ({
  _id: u._id, name: u.name, email: u.email, role: u.role, permissions: u.permissions, isActive: u.isActive,
  mfaEnabled: Boolean(u.mfa?.enabled), hasSignedUp: u.isVerified, createdAt: u.createdAt,
});

export async function listStaff(req, res) {
  const staff = await User.find({ role: { $in: STAFF_ROLES } }).sort({ createdAt: 1 }).lean();
  res.json({ success: true, staff: staff.map(staffView), roles: STAFF_ROLES, rolePermissions: ROLE_PERMISSIONS, grantable: GRANTABLE_PERMISSIONS });
}

const INVITE_TTL = 3 * 24 * 60 * 60 * 1000;
const invite = async (user) => emails.staffInvite(user, await createOneTimeToken(user, "reset-password", INVITE_TTL));

export async function createStaff(req, res) {
  const data = req.valid.body;
  if (await User.exists({ email: data.email })) {
    throw new AppError(409, "This email address already has an account. Use a separate work address for staff.", "DUPLICATE", [{ field: "email", message: "Already in use." }]);
  }
  const user = await User.create(data);
  await audit(req, "staff.create", { entity: "User", entityId: user._id, summary: `${user.email} as ${user.role}` });
  await invite(user);
  res.status(201).json({ success: true, staff: staffView(user), message: "Invitation sent." });
}

export async function updateStaff(req, res) {
  const { id } = req.valid.params;
  if (String(req.user._id) === id) throw new AppError(409, "You can't change your own role or access. Ask another super admin.", "SELF");

  const { before, user } = await withTransaction(async (session) => {
    const doc = await User.findOne({ _id: id, role: { $in: STAFF_ROLES } }).session(session);
    if (!doc) throw notFound("Staff member");
    const old = doc.toObject();
    doc.set(req.valid.body);
    if (["role", "isActive", "permissions"].some((path) => doc.isModified(path))) doc.tokenVersion += 1; // ends their session now
    await doc.save({ session });
    if (!(await User.exists({ role: "super_admin", isActive: true }).session(session))) {
      throw new AppError(409, "The store needs at least one active super admin.", "LAST_ADMIN");
    }
    return { before: old, user: doc };
  });
  await audit(req, "staff.update", {
    entity: "User",
    entityId: user._id,
    summary: user.email,
    changes: diff(before, user.toObject(), ["name", "role", "permissions", "isActive"]),
  });
  res.json({ success: true, staff: staffView(user) });
}

export async function resendInvite(req, res) {
  const user = await User.findOne({ _id: req.valid.params.id, role: { $in: STAFF_ROLES }, isVerified: false });
  if (!user) throw new AppError(409, "This person has already set up their account.", "ALREADY_SET_UP");
  await invite(user);
  res.json({ success: true, message: "Invitation sent." });
}

/** For someone who lost their phone: their next login starts two-step setup again. */
export async function resetMfa(req, res) {
  const user = await User.findOne({ _id: req.valid.params.id, role: { $in: STAFF_ROLES } });
  if (!user) throw notFound("Staff member");
  await revokeAll(user);
  await user.save();
  await User.updateOne({ _id: user._id }, { $set: { "mfa.enabled": false, "mfa.lastStep": 0 }, $unset: { "mfa.secret": 1, "mfa.recoveryCodes": 1 } });
  await audit(req, "staff.mfa_reset", { entity: "User", entityId: user._id, summary: user.email });
  res.json({ success: true, message: "Two-step login is reset." });
}

// --- Settings and audit log ---

export async function readSettings(req, res) {
  const settings = await getSettings();
  res.json({
    success: true,
    settings: { ...settings, currency: env.currency },
    services: { cardPayments: features.stripe, googleSignIn: features.google, imageUpload: features.cloudinary, email: features.email },
  });
}

export async function updateSettings(req, res) {
  const before = await getSettings();
  const changes = { ...req.valid.body };
  if (changes.promo) {
    const promo = (changes.promo = { ...before.promo, ...changes.promo });
    const problem = (field, message) => new AppError(422, message, "VALIDATION", [{ field: `promo.${field}`, message }]);
    if (promo.isActive && !promo.title) throw problem("title", "Write a headline, or turn the banner off.");
    if (Boolean(promo.linkLabel) !== Boolean(promo.linkUrl)) throw problem(promo.linkLabel ? "linkUrl" : "linkLabel", "Fill in both the button text and its link, or leave both empty.");
    if (promo.startsAt && promo.endsAt && promo.endsAt < promo.startsAt) throw problem("endsAt", "The last day can't be before the first day.");
  }
  for (const kind of ["standard", "express"]) {
    const min = changes[`${kind}MinDays`] ?? before[`${kind}MinDays`];
    const max = changes[`${kind}MaxDays`] ?? before[`${kind}MaxDays`];
    if (min > max) throw new AppError(422, "The most days can't be fewer than the fewest.", "VALIDATION", [{ field: `${kind}MaxDays`, message: "The most days can't be fewer than the fewest." }]);
  }
  const after = await Settings.findByIdAndUpdate("store", { $set: changes }, { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true }).lean();
  await audit(req, "settings.update", { entity: "Settings", entityId: "store", changes: diff(before, after, Object.keys(changes)) });
  res.json({ success: true, settings: after });
}

export async function listAuditLogs(req, res) {
  const { action, ...rest } = req.valid.query;
  const p = paging({ limit: 50, ...rest });
  const filter = action ? { action: new RegExp(`^${escapeRegex(action)}`) } : {};
  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  res.json({ success: true, logs, ...pageMeta(p, total) });
}
