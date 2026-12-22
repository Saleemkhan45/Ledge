import crypto from "node:crypto";
import { env } from "../config/env.js";
import AppError from "./AppError.js";

export const randomToken = () => crypto.randomBytes(32).toString("base64url");

/** Keyed hash, so a leaked database does not reveal usable tokens. */
export const hashToken = (token) => crypto.createHmac("sha256", env.refreshSecret).update(String(token)).digest("hex");

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // no I, L, O or U, which are easy to misread
export function randomCode(length) {
  return Array.from(crypto.randomBytes(length), (byte) => ALPHABET[byte % 32]).join("");
}

/** Six digits that are easy to type over from a phone. */
export const randomDigits = () => String(crypto.randomInt(1_000_000)).padStart(6, "0");

export function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/** True when MFA_ENCRYPTION_KEY can protect two-step login secrets. */
export const hasMfaKey = (key = env.mfaKey) => key.length >= 32 && !key.startsWith("replace_with");

const mfaKey = () => {
  // A missing key would hash to one everybody knows, so refuse instead of storing secrets under it.
  if (!hasMfaKey()) throw new AppError(503, "Two-step login can't be set up on this server yet: the MFA_ENCRYPTION_KEY setting is missing.", "MFA_UNAVAILABLE");
  return crypto.createHash("sha256").update(env.mfaKey).digest();
};

export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", mfaKey(), iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url")).join(".");
}

export function decrypt(payload) {
  const [iv, tag, data] = payload.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", mfaKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
