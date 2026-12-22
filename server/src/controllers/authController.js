import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import User from "../models/User.js";
import AppError from "../utils/AppError.js";
import { env } from "../config/env.js";
import { isStaff, permissionsFor } from "../config/permissions.js";
import { getSettings } from "../models/Settings.js";
import { audit } from "../services/auditService.js";
import { emails } from "../services/emailService.js";
import * as tokens from "../services/tokenService.js";
import { decrypt, encrypt, hashToken, randomCode } from "../utils/crypto.js";
import { newSecret, otpauthUrl, verifyCode as verifyAppCode } from "../utils/totp.js";

const LOCK_AFTER = 5;
const LOCK_MINUTES = 15;
// Compared against when the email is unknown, so the answer takes as long as for a real account.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);

export function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatar: user.avatar,
    role: user.role,
    isVerified: user.isVerified,
    addresses: user.addresses,
    wishlist: user.wishlist,
    permissions: permissionsFor(user),
  };
}

/** The email goes out in the background, so the page doesn't wait for the mail server. */
async function sendConfirmation(user) {
  const confirmation = await tokens.createEmailConfirmation(user);
  emails.verify(user, confirmation);
}

export async function register(req, res) {
  const { name, email, password } = req.valid.body;
  const existing = await User.findOne({ email });
  if (existing) {
    emails.alreadyRegistered(existing);
  } else {
    await sendConfirmation(await User.create({ name, email, password }));
  }
  // The same answer either way, so this form can't be used to find out who has an account.
  res.status(201).json({ success: true, message: "Check your inbox to confirm your email address." });
}

async function confirm(res, user) {
  if (!user.isVerified) {
    user.isVerified = true;
    await user.save();
  }
  res.json({ success: true, message: "Your email address is confirmed." });
}
export const verifyEmail = async (req, res) => confirm(res, await tokens.userFromEmailLink(req.valid.body.token));
export const verifyCode = async (req, res) => confirm(res, await tokens.userFromEmailCode(req.valid.body.email, req.valid.body.code));

export async function resendVerification(req, res) {
  const user = await User.findOne({ email: req.valid.body.email, isVerified: false, isActive: true });
  if (user) await sendConfirmation(user);
  res.json({ success: true, message: "If this address still needs confirming, a new code is on its way." });
}

const badLogin = () => new AppError(401, "The email address or password is incorrect.", "BAD_LOGIN");

async function recordFailure(user) {
  const updated = await User.findByIdAndUpdate(user._id, { $inc: { failedLogins: 1 } }, { returnDocument: "after" }).select("+failedLogins");
  if (updated.failedLogins >= LOCK_AFTER) {
    await User.updateOne({ _id: user._id }, { $set: { failedLogins: 0, lockUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) } });
  }
}

const isLocked = (user) => user.lockUntil && user.lockUntil > new Date();

async function checkCredentials({ email, password }) {
  const user = await User.findOne({ email }).select("+password +lockUntil +failedLogins +mfa.secret +mfa.lastStep +mfa.recoveryCodes");
  if (!user || !user.password) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw badLogin();
  }
  if (isLocked(user)) throw new AppError(429, `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes, or reset your password.`, "LOCKED");
  if (!(await user.checkPassword(password))) {
    await recordFailure(user);
    throw badLogin();
  }
  if (!user.isActive) throw new AppError(403, "This account is disabled. Contact support for help.", "DISABLED");
  return user;
}

const clearFailures = (user) => User.updateOne({ _id: user._id }, { $set: { failedLogins: 0 }, $unset: { lockUntil: 1 } });

export async function login(req, res) {
  const user = await checkCredentials(req.valid.body);
  if (!user.isVerified) throw new AppError(403, "Confirm your email address first.", "UNVERIFIED");
  await clearFailures(user);
  const accessToken = await tokens.startSession(res, user, "storefront");
  res.json({ success: true, accessToken, user: publicUser(user) });
}

export async function adminLogin(req, res) {
  const user = await checkCredentials(req.valid.body);
  if (!isStaff(user)) throw badLogin();

  if (!user.mfa.enabled && !env.adminMfaRequired) return finishAdminLogin(req, res, user);

  const mfaToken = tokens.signMfaToken(user);
  if (user.mfa.enabled) return res.json({ success: true, step: "code", mfaToken });

  // First login: the secret counts only once a code from it has been entered.
  const secret = newSecret();
  await User.updateOne({ _id: user._id }, { $set: { "mfa.secret": encrypt(secret), "mfa.lastStep": 0 } });
  const { storeName } = await getSettings();
  const qr = await QRCode.toDataURL(otpauthUrl(secret, user.email, `${storeName} admin`), { margin: 1, width: 220 });
  res.json({ success: true, step: "setup", mfaToken, qr, secret });
}

export async function adminVerifyCode(req, res) {
  const { mfaToken, code } = req.valid.body;
  const claims = tokens.verifyMfaToken(mfaToken);
  const user = claims && (await User.findById(claims.sub).select("+lockUntil +mfa.secret +mfa.lastStep +mfa.recoveryCodes"));
  if (!user || !user.isActive || !isStaff(user) || user.tokenVersion !== claims.ver || !user.mfa.secret) {
    throw new AppError(401, "This sign-in took too long. Start again.", "MFA_EXPIRED");
  }
  if (isLocked(user)) throw new AppError(429, `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.`, "LOCKED");

  const cleaned = code.replace(/[\s-]/g, "").toUpperCase();
  let accepted = false;
  if (/^\d{6}$/.test(cleaned)) {
    const step = verifyAppCode(decrypt(user.mfa.secret), cleaned, { lastStep: user.mfa.lastStep });
    if (step) {
      const claimed = await User.updateOne({ _id: user._id, "mfa.lastStep": { $lt: step } }, { $set: { "mfa.lastStep": step } });
      accepted = claimed.modifiedCount === 1;
    }
  } else if (user.mfa.enabled) {
    const hash = hashToken(cleaned);
    const used = await User.updateOne({ _id: user._id, "mfa.recoveryCodes": hash }, { $pull: { "mfa.recoveryCodes": hash } });
    accepted = used.modifiedCount === 1;
  }
  if (!accepted) {
    await recordFailure(user);
    throw new AppError(401, "That code isn't right. Enter the newest code from your app.", "BAD_CODE");
  }

  let recoveryCodes;
  if (!user.mfa.enabled) {
    recoveryCodes = Array.from({ length: 8 }, () => randomCode(10));
    await User.updateOne({ _id: user._id }, { $set: { "mfa.enabled": true, "mfa.recoveryCodes": recoveryCodes.map(hashToken) } });
    await audit(req, "auth.mfa_enabled", { actor: user, entity: "User", entityId: user._id });
  }
  return finishAdminLogin(req, res, user, { recoveryCodes });
}

async function finishAdminLogin(req, res, user, extra = {}) {
  await clearFailures(user);
  await audit(req, "auth.admin_login", { actor: user, entity: "User", entityId: user._id });
  const accessToken = await tokens.startSession(res, user, "admin");
  res.json({ success: true, step: "done", accessToken, user: publicUser(user), ...extra });
}

export async function refresh(req, res) {
  const { user, accessToken } = await tokens.rotateSession(req, res, req.audience);
  res.json({ success: true, accessToken, user: publicUser(user) });
}

export async function logout(req, res) {
  await tokens.endSession(req, res, req.audience);
  res.json({ success: true });
}

export async function forgotPassword(req, res) {
  const user = await User.findOne({ email: req.valid.body.email, isActive: true });
  if (user) {
    const token = await tokens.createOneTimeToken(user, "reset-password");
    emails.resetPassword(user, token, isStaff(user) ? env.adminUrl : env.clientUrl);
  }
  res.json({ success: true, message: "If there is an account for this address, a reset link is on its way." });
}

export async function resetPassword(req, res) {
  const user = await tokens.useOneTimeToken(req.valid.body.token, "reset-password");
  user.password = req.valid.body.password;
  user.isVerified = true; // they opened a link sent to this address
  await tokens.revokeAll(user);
  await user.save();
  await clearFailures(user);
  if (isStaff(user)) await audit(req, "auth.password_reset", { actor: user, entity: "User", entityId: user._id });
  res.json({ success: true, message: "Your password is changed. Sign in with the new one." });
}

export function me(req, res) {
  res.json({ success: true, user: publicUser(req.user) });
}
