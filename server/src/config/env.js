import dotenv from "dotenv";

dotenv.config({ quiet: true });

/**
 * Hosting dashboards can keep a quote mark from a pasted `KEY="value"` line, often only the closing one. No setting
 * here starts or ends with a quote, so stray ones and surrounding spaces are removed.
 */
export const cleanSetting = (value) => (typeof value === "string" ? value.trim().replace(/^["']+|["']+$/g, "").trim() : value);

const raw = Object.fromEntries(Object.entries(process.env).map(([key, value]) => [key, cleanSetting(value)]));
const flag = (value, fallback) => (value === undefined || value === "" ? fallback : value === "true");
const trimUrl = (value, fallback) => (value || fallback).replace(/\/+$/, "");

// On Vercel the shop, the admin (under /admin) and the API share the project's address, so it needn't be typed in.
const vercelSite = raw.VERCEL_PROJECT_PRODUCTION_URL ? `https://${raw.VERCEL_PROJECT_PRODUCTION_URL}` : "";

export const env = Object.freeze({
  nodeEnv: raw.NODE_ENV || "development",
  // Vercel's live site counts as production without NODE_ENV, which would also skip the build tools while installing.
  isProd: raw.NODE_ENV === "production" || raw.VERCEL_ENV === "production",
  isTest: raw.NODE_ENV === "test",
  port: Number(raw.PORT) || 5000,
  mongoUri: raw.MONGO_URI || "",
  clientUrl: trimUrl(raw.CLIENT_URL || vercelSite, "http://localhost:5173"),
  adminUrl: trimUrl(raw.ADMIN_URL || (vercelSite && `${vercelSite}/admin`), "http://localhost:5174"),
  apiUrl: trimUrl(raw.API_URL || vercelSite, "http://localhost:5000"),
  currency: (raw.STORE_CURRENCY || "PKR").toUpperCase(),
  timezone: raw.STORE_TIMEZONE || "UTC",
  accessSecret: raw.JWT_ACCESS_SECRET || "",
  refreshSecret: raw.JWT_REFRESH_SECRET || "",
  mfaKey: raw.MFA_ENCRYPTION_KEY || "",
  adminMfaRequired: flag(raw.ADMIN_MFA_REQUIRED, true),
  cookieSameSite: raw.COOKIE_SAMESITE || "lax",
  trustProxy: Number(raw.TRUST_PROXY) || (raw.VERCEL ? 1 : 0),
  rateLimitMax: Number(raw.RATE_LIMIT_MAX) || 600,
  google: { id: raw.GOOGLE_CLIENT_ID || "", secret: raw.GOOGLE_CLIENT_SECRET || "" },
  cloudinary: {
    cloudName: (raw.CLOUDINARY_CLOUD_NAME || "").trim(),
    apiKey: (raw.CLOUDINARY_API_KEY || "").trim(),
    apiSecret: (raw.CLOUDINARY_API_SECRET || "").trim(),
  },
  stripe: { secretKey: raw.PAYMENT_SECRET_KEY || "", webhookSecret: raw.PAYMENT_WEBHOOK_SECRET || "" },
  email: { apiKey: raw.EMAIL_API_KEY || "", from: raw.EMAIL_FROM || "Store <onboarding@resend.dev>" },
  smtp: {
    host: raw.SMTP_HOST || "smtp.gmail.com",
    port: Number(raw.SMTP_PORT) || 465,
    user: (raw.SMTP_USER || "").trim(),
    password: (raw.SMTP_PASSWORD || "").replace(/\s/g, ""), // Google shows app passwords in four groups with spaces
  },
});

/** Browsers send only the origin ("https://site"), so an address with a path such as /admin is compared by its origin. */
export const originOf = (url) => {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
};

export const features = Object.freeze({
  stripe: Boolean(env.stripe.secretKey && env.stripe.webhookSecret),
  google: Boolean(env.google.id && env.google.secret),
  cloudinary: Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret),
  email: Boolean(env.email.apiKey || (env.smtp.user && env.smtp.password)),
});

/** Lists every configuration problem at once so they can be fixed in one pass. */
export function findEnvProblems(e = env, f = features) {
  const problems = [];
  if (!e.mongoUri) problems.push("MONGO_URI is empty. Add your MongoDB connection string to server/.env.");
  for (const [name, value] of [
    ["JWT_ACCESS_SECRET", e.accessSecret],
    ["JWT_REFRESH_SECRET", e.refreshSecret],
    ["MFA_ENCRYPTION_KEY", e.mfaKey],
  ]) {
    if (value.length < 32 || value.startsWith("replace_with")) {
      problems.push(`${name} must be a random string of at least 32 characters.`);
    }
  }
  if (e.accessSecret && e.accessSecret === e.refreshSecret) {
    problems.push("JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different.");
  }
  if (!["lax", "strict", "none"].includes(e.cookieSameSite)) {
    problems.push("COOKIE_SAMESITE must be lax, strict or none.");
  }
  if (e.isProd) {
    for (const [name, url] of [["CLIENT_URL", e.clientUrl], ["ADMIN_URL", e.adminUrl], ["API_URL", e.apiUrl]]) {
      if (!url.startsWith("https://")) problems.push(`${name} must use https in production.`);
    }
    if (!e.adminMfaRequired) problems.push("ADMIN_MFA_REQUIRED must be true in production.");
    if (!f.email) problems.push("Email isn't set up. Production needs SMTP_USER and SMTP_PASSWORD, or EMAIL_API_KEY, for verification and password emails.");
  }
  return problems;
}
