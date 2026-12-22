import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import Session from "../models/Session.js";
import OneTimeToken from "../models/OneTimeToken.js";
import User from "../models/User.js";
import AppError from "../utils/AppError.js";
import { env } from "../config/env.js";
import { isStaff } from "../config/permissions.js";
import { hashToken, randomDigits, randomToken, safeEqual } from "../utils/crypto.js";

const ISSUER = "ecommerce-api";
const ACCESS_TTL = "15m";
const DAY = 24 * 60 * 60 * 1000;
const REFRESH_TTL = { storefront: 30 * DAY, admin: DAY / 2 };
const ROTATION_GRACE_MS = 10_000; // two tabs refreshing together is not theft
const COOKIE = { storefront: "store_rt", admin: "admin_rt" };

const sign = (claims, expiresIn) => jwt.sign(claims, env.accessSecret, { algorithm: "HS256", issuer: ISSUER, expiresIn });

function verify(token, audience) {
  try {
    return jwt.verify(token, env.accessSecret, { algorithms: ["HS256"], issuer: ISSUER, audience });
  } catch {
    return null;
  }
}

export const signAccessToken = (user, audience, family) =>
  sign({ sub: String(user._id), aud: audience, ver: user.tokenVersion, fam: family }, ACCESS_TTL);
export const verifyAccessToken = (token) => verify(token, ["storefront", "admin"]);

/** Proves the password step of an admin login was passed. It opens nothing but the code step. */
export const signMfaToken = (user) => sign({ sub: String(user._id), aud: "mfa", ver: user.tokenVersion }, "5m");
export const verifyMfaToken = (token) => verify(token, "mfa");

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.isProd || env.cookieSameSite === "none",
  sameSite: env.cookieSameSite,
  path: "/api/v1/auth",
});

function setCookie(res, audience, token) {
  res.cookie(COOKIE[audience], token, { ...cookieOptions(), maxAge: REFRESH_TTL[audience] });
}

export const clearCookie = (res, audience) => res.clearCookie(COOKIE[audience], cookieOptions());

async function issue(res, user, audience, family, expiresAt) {
  const token = randomToken();
  await Session.create({ user: user._id, audience, family, tokenHash: hashToken(token), expiresAt });
  setCookie(res, audience, token);
  return signAccessToken(user, audience, family);
}

export const startSession = (res, user, audience) =>
  issue(res, user, audience, crypto.randomUUID(), new Date(Date.now() + REFRESH_TTL[audience]));

const expired = () => new AppError(401, "Your session has ended. Sign in again.", "UNAUTHENTICATED");

/** Swaps the refresh token for a new one. Seeing a used token again means it was copied, so the whole login is ended. */
export async function rotateSession(req, res, audience) {
  const token = req.cookies?.[COOKIE[audience]];
  if (!token) throw expired();

  const now = new Date();
  const filter = { tokenHash: hashToken(token), audience, revokedAt: null, expiresAt: { $gt: now } };
  let session = await Session.findOneAndUpdate({ ...filter, rotatedAt: null }, { $set: { rotatedAt: now } });

  if (!session) {
    const used = await Session.findOne(filter);
    if (used && now - used.rotatedAt < ROTATION_GRACE_MS) {
      session = used;
    } else {
      if (used) await revokeFamily(used.family);
      clearCookie(res, audience);
      throw expired();
    }
  }

  const user = await User.findById(session.user);
  if (!user || !user.isActive || (audience === "admin" && !isStaff(user))) {
    await revokeFamily(session.family);
    clearCookie(res, audience);
    throw expired();
  }
  // The original expiry is kept, so a login cannot be extended for ever.
  const accessToken = await issue(res, user, audience, session.family, session.expiresAt);
  return { user, accessToken };
}

export const revokeFamily = (family) => Session.updateMany({ family, revokedAt: null }, { $set: { revokedAt: new Date() } });

export async function endSession(req, res, audience) {
  const token = req.cookies?.[COOKIE[audience]];
  if (token) {
    const session = await Session.findOne({ tokenHash: hashToken(token) });
    if (session) await revokeFamily(session.family);
  }
  clearCookie(res, audience);
}

/** Ends every login of this user and invalidates access tokens already handed out. The caller saves the user. */
export async function revokeAll(user) {
  user.tokenVersion += 1;
  await Session.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

const ONE_TIME_TTL = { "verify-email": DAY, "reset-password": 60 * 60 * 1000 };

/** Creates a single-use token and cancels earlier ones for the same purpose. */
export async function createOneTimeToken(user, purpose, ttl = ONE_TIME_TTL[purpose]) {
  await OneTimeToken.deleteMany({ user: user._id, purpose });
  const token = randomToken();
  await OneTimeToken.create({ user: user._id, purpose, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + ttl) });
  return token;
}

export async function useOneTimeToken(token, purpose) {
  const row = await OneTimeToken.findOneAndDelete({ tokenHash: hashToken(token), purpose, expiresAt: { $gt: new Date() } });
  if (!row) throw new AppError(400, "This link has expired or was already used. Request a new one.", "BAD_TOKEN");
  const user = await User.findById(row.user);
  if (!user || !user.isActive) throw new AppError(400, "This account isn't available.", "BAD_TOKEN");
  return user;
}

const CODE_TRIES = 5;
const codeHash = (user, code) => hashToken(`${user._id}:${code}`);

/**
 * A link and a six-digit code for one email. Links in earlier emails keep working until they expire,
 * so it doesn't matter which email someone opens. Only the newest code counts.
 */
export async function createEmailConfirmation(user) {
  await OneTimeToken.updateMany({ user: user._id, purpose: "verify-email" }, { $unset: { codeHash: 1 } });
  const token = randomToken();
  const code = randomDigits();
  await OneTimeToken.create({
    user: user._id,
    purpose: "verify-email",
    tokenHash: hashToken(token),
    codeHash: codeHash(user, code),
    expiresAt: new Date(Date.now() + ONE_TIME_TTL["verify-email"]),
  });
  return { token, code };
}

/** Opening the link twice is fine: it can only ever confirm the address it was sent to. */
export async function userFromEmailLink(token) {
  const row = await OneTimeToken.findOne({ tokenHash: hashToken(token), purpose: "verify-email", expiresAt: { $gt: new Date() } });
  const user = row && (await User.findById(row.user));
  if (!user || !user.isActive) throw new AppError(400, "This link has expired or isn't complete.", "BAD_TOKEN");
  return user;
}

const EMAIL_CHANGE_TTL = 30 * 60 * 1000;
const changeHash = (user, email, code) => hashToken(`${user._id}:${email}:${code}`);

/** A code sent to the new address. Asking again cancels the earlier code. */
export async function createEmailChange(user, email) {
  await OneTimeToken.deleteMany({ user: user._id, purpose: "change-email" });
  const code = randomDigits();
  await OneTimeToken.create({
    user: user._id,
    purpose: "change-email",
    email,
    tokenHash: hashToken(randomToken()),
    codeHash: changeHash(user, email, code),
    expiresAt: new Date(Date.now() + EMAIL_CHANGE_TTL),
  });
  return code;
}

/** The new address, once the newest code sent to it is entered. A code works once, with a few tries. */
export async function emailFromChangeCode(user, code) {
  const row = await OneTimeToken.findOneAndUpdate(
    { user: user._id, purpose: "change-email", attempts: { $lt: CODE_TRIES }, expiresAt: { $gt: new Date() } },
    { $inc: { attempts: 1 } }
  );
  if (!row || !safeEqual(row.codeHash, changeHash(user, row.email, code))) {
    const message = "That code doesn't work. Use the one in the newest email, or send a new code.";
    throw new AppError(422, message, "VALIDATION", [{ field: "code", message }]);
  }
  await row.deleteOne();
  return row.email;
}

/** The answer is the same for a wrong code, a used-up code and an unknown address. */
export async function userFromEmailCode(email, code) {
  const user = await User.findOne({ email, isActive: true });
  const row =
    user &&
    (await OneTimeToken.findOneAndUpdate(
      { user: user._id, purpose: "verify-email", codeHash: { $type: "string" }, attempts: { $lt: CODE_TRIES }, expiresAt: { $gt: new Date() } },
      { $inc: { attempts: 1 } }
    ));
  if (!row || !safeEqual(row.codeHash, codeHash(user, code))) {
    throw new AppError(400, "That code doesn't work. Use the one in the newest email, or send a new code.", "BAD_CODE");
  }
  return user;
}
