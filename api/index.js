// Vercel runs this file for every /api request (see vercel.json). Locally, server/server.js runs the same app.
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

let ready;
let lastChores = 0;

export default async function handler(req, res) {
  if (problems.length) return refuse(res, `The store isn't set up yet. ${setupHint}`);
  try {
    await (ready ??= connectDb(env.mongoUri));
  } catch (error) {
    ready = undefined; // the next visitor tries again
    // The message only: a connection error object can contain the database address.
    console.error("Database connection failed:", error.message);
    return refuse(res, "The store can't reach its database right now. Try again in a minute.");
  }

  // The long-running server does these every five minutes; here they ride along with visitors.
  if (Date.now() - lastChores > 5 * 60_000) {
    lastChores = Date.now();
    inBackground(settleStalePayments().catch((error) => console.error(error.message)));
    sendStockAlertsSoon();
  }

  return app(req, res);
}
