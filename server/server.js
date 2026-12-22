import mongoose from "mongoose";
import app from "./src/app.js";
import { connectDb } from "./src/config/db.js";
import { env, features, findEnvProblems } from "./src/config/env.js";
import { settleStalePayments } from "./src/services/orderService.js";
import { sendStockAlertsSoon } from "./src/services/stockAlertService.js";

async function start() {
  const problems = findEnvProblems();
  if (problems.length) {
    console.error(`The server can't start yet:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    process.exit(1);
  }

  await connectDb(env.mongoUri);
  console.log("MongoDB connected");

  const server = app.listen(env.port, () => {
    console.log(`API running on http://localhost:${env.port}/api/v1/health`);
    const off = Object.entries(features).filter(([, on]) => !on).map(([name]) => name);
    if (off.length) console.log(`Not configured yet: ${off.join(", ")}`);
  });

  const timer = setInterval(() => {
    settleStalePayments().catch((e) => console.error(e));
    sendStockAlertsSoon();
  }, 5 * 60_000);

  const stop = () => {
    clearInterval(timer);
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

start().catch((error) => {
  // The message only: a connection error object can contain the database address.
  console.error("Server startup failed:", error.message);
  process.exit(1);
});
