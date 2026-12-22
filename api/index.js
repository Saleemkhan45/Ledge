// Vercel runs this file for every /api request (see vercel.json). Locally, server/server.js runs the same app.
import crypto from "node:crypto";
import { waitUntil } from "@vercel/functions";
import app from "../server/src/app.js";
import { connectDb } from "../server/src/config/db.js";
import { env, findEnvProblems } from "../server/src/config/env.js";
import { settleStalePayments } from "../server/src/services/orderService.js";
import { sendStockAlertsSoon } from "../server/src/services/stockAlertService.js";
import { inBackground, setKeepAlive } from "../server/src/utils/background.js";

setKeepAlive(waitUntil);

// The two-step login key is only needed by the admin's sign-in, which refuses on its own without it (utils/crypto.js),
// so the shop keeps working while it is missing.
const all = findEnvProblems();
const problems = all.filter((p) => !p.startsWith("MFA_ENCRYPTION_KEY"));
if (all.length > problems.length) console.error("MFA_ENCRYPTION_KEY is missing or too short: staff can't set up two-step login until it is added in Vercel.");
if (problems.length) console.error(`The store can't start yet:\n${problems.map((p) => `  - ${p}`).join("\n")}`);

// Names and lengths only, never values, so the owner can fix a setting without opening the logs.
const describe = (name) => {
  const value = process.env[name];
  if (!value) return `${name} is missing`;
  if (value !== value.trim()) return `${name} starts or ends with a space`;
  return `${name} has ${value.length} characters`;
};
const named = [...new Set(problems.flatMap((p) => p.match(/\b[A-Z][A-Z_]{3,}\b/g) || []))];
const letters = (s) => s.toUpperCase().replace(/[^A-Z]/g, "");
// Catches a name typed with a space, an "=" or a missing part, such as "MFA_ENCRYPTION".
const lookalikes = Object.keys(process.env).filter((key) =>
  named.some((name) => key !== name && (letters(key).includes(letters(name)) || (letters(key).length > 5 && letters(name).includes(letters(key)))))
);
const setupHint = `Check these settings in Vercel: ${named.map(describe).join("; ")}.${lookalikes.length ? ` Settings with similar names: ${lookalikes.map((key) => `"${key}"`).join(", ")}.` : ""}`;

const refuse = (res, message) => {
  res.statusCode = 503;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify({ success: false, message }));
};

/**
 * Short codes for each part of the address, keyed with a server secret: whoever has the settings can compare them
 * with their own copy, and a visitor learns nothing.
 */
function uriFingerprint(uri) {
  const parts = uri.match(/^(mongodb(?:\+srv)?):\/\/([^:@/]*):?([^@/]*)@([^/?]*)\/?([^?]*)\??(.*)$/);
  if (!parts) return "unreadable";
  const code = (text) => crypto.createHmac("sha256", env.accessSecret).update(text).digest("hex").slice(0, 6);
  const [, scheme, user, password, host, db, options] = parts;
  return `${scheme}, user ${code(user)}, password ${code(password)} (${password.length}), host ${code(host)}, database ${code(db)}, options ${code(options)}`;
}

/** Says what kind of problem it is, never the address or password. */
function explainDbProblem(error) {
  const uri = env.mongoUri; // stray quote marks and spaces are already removed (config/env.js)
  if (error.name === "MongoParseError" || /scheme|Invalid connection string|URI/i.test(error.message)) return "MONGO_URI in Vercel isn't a valid connection string; paste it again from server/.env.";
  if (/auth|password|credential/i.test(error.message) || error.code === 18 || error.code === 8000) {
    return `Atlas refused the user name or password in MONGO_URI (${error.name}${error.code ? ` ${error.code}` : ""}). Check code: ${uriFingerprint(uri)}.`;
  }
  if (error.name === "MongoServerSelectionError" || /timed out|ECONNREFUSED|ENOTFOUND|whitelist|IP/i.test(error.message)) {
    return "Atlas didn't let this server in. In Atlas, open Network Access and allow access from anywhere (0.0.0.0/0).";
  }
  return "Try again in a minute.";
}

let ready;
let lastChores = 0;

export default async function handler(req, res) {
  // Catalogue pages, robots.txt and the sitemap come here too (vercel.json). Without the database a page is still sent,
  // only with the shop's general title and picture (routes/seoRoutes.js).
  const isPage = !req.url.startsWith("/api/");
  if (problems.length) return isPage ? app(req, res) : refuse(res, `The store isn't set up yet. ${setupHint}`);
  try {
    await (ready ??= connectDb(env.mongoUri, 2)); // two tries of 10 seconds fit in the function's 30
  } catch (error) {
    ready = undefined; // the next visitor tries again
    // The message only: a connection error object can contain the database address.
    console.error("Database connection failed:", error.message);
    if (isPage) return app(req, res);
    return refuse(res, `The store can't reach its database right now. ${explainDbProblem(error)}`);
  }

  // The long-running server does these every five minutes; here they ride along with visitors.
  if (Date.now() - lastChores > 5 * 60_000) {
    lastChores = Date.now();
    inBackground(settleStalePayments().catch((error) => console.error(error.message)));
    sendStockAlertsSoon();
  }

  return app(req, res);
}
