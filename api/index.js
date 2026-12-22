// Vercel runs this file for every /api request (see vercel.json). Locally, server/server.js runs the same app.
import { waitUntil } from "@vercel/functions";
import app from "../server/src/app.js";
import { connectDb } from "../server/src/config/db.js";
import { env, findEnvProblems } from "../server/src/config/env.js";
import { settleStalePayments } from "../server/src/services/orderService.js";
import { sendStockAlertsSoon } from "../server/src/services/stockAlertService.js";
import { inBackground, setKeepAlive } from "../server/src/utils/background.js";

setKeepAlive(waitUntil);

const problems = findEnvProblems();
if (problems.length) console.error(`The store can't start yet:\n${problems.map((p) => `  - ${p}`).join("\n")}`);

const refuse = (res, message) => {
  res.statusCode = 503;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify({ success: false, message }));
};

let ready;
let lastChores = 0;

export default async function handler(req, res) {
  // Names only, never values, so the owner can fix them without opening the logs.
  if (problems.length) return refuse(res, `The store isn't set up yet. Check these settings in Vercel: ${[...new Set(problems.flatMap((p) => p.match(/\b[A-Z][A-Z_]{3,}\b/g) || []))].join(", ")}.`);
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
