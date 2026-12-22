import crypto from "node:crypto";
import { safeEqual } from "./crypto.js";

// RFC 6238 time-based codes: SHA-1, 30 seconds, 6 digits. That is what authenticator apps expect.
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;

export function toBase32(buffer) {
  let bits = "";
  for (const byte of buffer) bits += byte.toString(2).padStart(8, "0");
  return (bits.match(/.{1,5}/g) || []).map((chunk) => BASE32[parseInt(chunk.padEnd(5, "0"), 2)]).join("");
}

function fromBase32(text) {
  let bits = "";
  for (const char of text) bits += BASE32.indexOf(char).toString(2).padStart(5, "0");
  return Buffer.from((bits.match(/.{8}/g) || []).map((byte) => parseInt(byte, 2)));
}

export const newSecret = () => toBase32(crypto.randomBytes(20));

export function codeAt(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = crypto.createHmac("sha1", fromBase32(secret)).update(counter).digest();
  const offset = digest[19] & 0xf;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/**
 * Returns the matching time step, or null. One step of clock drift is allowed either way.
 * Steps up to lastStep are refused, so a code cannot be used twice.
 */
export function verifyCode(secret, code, { lastStep = 0, now = Date.now() } = {}) {
  const current = Math.floor(now / 1000 / STEP_SECONDS);
  for (const step of [current, current - 1, current + 1]) {
    if (step > lastStep && safeEqual(codeAt(secret, step), code)) return step;
  }
  return null;
}

export const otpauthUrl = (secret, email, issuer) =>
  `otpauth://totp/${encodeURIComponent(`${issuer}:${email}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`;
