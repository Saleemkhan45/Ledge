import path from "node:path";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { CSP_DIRECTIVES } from "./config/csp.js";
import { env, originOf } from "./config/env.js";
import { stripeWebhook } from "./controllers/shopController.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { apiLimiter, rejectOperators, requestId, requestLog } from "./middleware/security.js";
import adminRoutes from "./routes/adminRoutes.js";
import { hasMfaKey } from "./utils/crypto.js";
import seoRoutes from "./routes/seoRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import shopRoutes from "./routes/shopRoutes.js";

const app = express();
const mediaDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../public/media");

app.set("trust proxy", env.trustProxy);
app.use(requestId, requestLog);
// The storefront and admin run on other origins and show images from /media.
// The same policy as the built pages (config/csp.js), since the catalogue pages are also sent from here.
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" }, contentSecurityPolicy: { useDefaults: false, directives: CSP_DIRECTIVES }, referrerPolicy: { policy: "strict-origin-when-cross-origin" }, frameguard: { action: "deny" } }));
app.use(
  cors({
    origin: [...new Set([env.clientUrl, env.adminUrl].map(originOf))],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Authorization", "Content-Type", "X-Client"],
    exposedHeaders: ["Content-Disposition"],
    maxAge: 600,
  })
);

app.use("/media", express.static(mediaDir, { maxAge: "7d", index: false }));

// Stripe signs the exact bytes it sends, so this route must come before the JSON parser.
app.post("/api/v1/payments/webhook", express.raw({ type: "application/json", limit: "1mb" }), stripeWebhook);

app.get("/api/v1/health", (req, res) => {
  const database = mongoose.connection.readyState === 1;
  // twoStepLogin says only whether staff can set up two-step login (MFA_ENCRYPTION_KEY is present), never the key.
  res.status(database ? 200 : 503).json({ success: database, message: database ? "E-commerce API is running" : "The database isn't connected", twoStepLogin: hasMfaKey() });
});

app.use("/api", apiLimiter, express.json({ limit: "1mb" }), cookieParser(), rejectOperators);
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store"); // answers hold prices, stock and personal data
  next();
});
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1", shopRoutes);
app.use(seoRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
