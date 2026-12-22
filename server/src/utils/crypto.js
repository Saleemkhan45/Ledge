import crypto from "node:crypto";
import { env } from "../config/env.js";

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

const mfaKey = () => crypto.createHash("sha256").update(env.mfaKey).digest();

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
