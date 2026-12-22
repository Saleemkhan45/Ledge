import crypto from "node:crypto";
import { rateLimit } from "express-rate-limit";
import AppError from "../utils/AppError.js";
import { env, originOf } from "../config/env.js";

export function requestId(req, res, next) {
  req.id = crypto.randomUUID();
  res.setHeader("X-Request-Id", req.id);
  next();
}

export function requestLog(req, res, next) {
  if (env.isTest) return next();
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const ms = Math.round(Number(process.hrtime.bigint() - start) / 1e6);
    // Path only: query strings can hold search terms or email addresses.
    console.log(`${req.method} ${req.baseUrl}${req.path} ${res.statusCode} ${ms}ms`);
  });
  next();
}

/** Refuses MongoDB operators ("$gt") and dotted paths in request bodies and queries. */
export function rejectOperators(req, res, next) {
  const unsafe = (value) =>
    value !== null &&
    typeof value === "object" &&
    Object.entries(value).some(([key, inner]) => key.startsWith("$") || key.includes(".") || key === "__proto__" || unsafe(inner));
  if (unsafe(req.body) || unsafe(req.query)) {
    return next(new AppError(400, "The request contains characters that aren't allowed.", "BAD_INPUT"));
  }
  next();
}

/**
 * CSRF guard for the few routes that rely on a cookie. Browsers cannot send the X-Client header
 * cross-site without a CORS preflight, and the Origin must belong to that same app.
 */
export function requireTrustedClient(req, res, next) {
  const audience = req.get("X-Client");
  const expected = originOf({ storefront: env.clientUrl, admin: env.adminUrl }[audience]);
  const origin = req.get("Origin");
  if (!expected || (origin && origin !== expected)) {
    return next(new AppError(403, "This request didn't come from a trusted page.", "UNTRUSTED_ORIGIN"));
  }
  req.audience = audience;
  next();
}

const limiter = (minutes, limit, message, extra = {}) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => env.isTest && process.env.ENABLE_RATE_LIMITS !== "true",
    handler: (req, res, next) => next(new AppError(429, message, "RATE_LIMITED")),
    ...extra,
  });

export const apiLimiter = limiter(15, env.rateLimitMax, "Too many requests. Wait a few minutes and try again.");
export const loginLimiter = limiter(15, 10, "Too many attempts. Wait 15 minutes and try again.", { skipSuccessfulRequests: true });
export const emailLimiter = limiter(60, 6, "Too many requests. Wait an hour and try again.");
// Asking for another confirmation email: often enough to be useful, not enough to flood somebody's inbox.
const perAddress = { keyGenerator: (req) => req.valid.body.email };
export const resendLimiters = [
  limiter(60, 30, "Too many requests. Wait an hour and try again."),
  limiter(60, 8, "We've sent several emails to this address. Look in your spam folder, or try again in an hour.", perAddress),
  limiter(25 / 60, 1, "We've just sent an email. Wait half a minute before asking for another.", perAddress),
];
export const alertLimiter = limiter(60, 20, "Too many requests. Wait an hour and try again.");
export const lookupLimiter = limiter(15, 20, "Too many lookups. Wait a few minutes and try again.");
export const checkoutLimiter = limiter(15, 30, "Too many checkout attempts. Wait a few minutes and try again.");
