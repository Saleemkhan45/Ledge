// Usage: npm run test:email            sends a test message to your own sending address
//        npm run test:email -- you@example.com
import mongoose from "mongoose";
import { connectDb } from "../config/db.js";
import { env, features } from "../config/env.js";
import { explainEmailProblem, sendTestEmail } from "../services/emailService.js";

async function main() {
  if (!features.email) throw new Error("Email isn't set up yet. Fill in SMTP_USER and SMTP_PASSWORD in server/.env, save the file, and run this again.");
  const to = process.argv[2] || env.smtp.user;
  if (!to) throw new Error("Add the address to send to: npm run test:email -- you@example.com");
  await connectDb(env.mongoUri); // the message carries the store's name from the admin area
  await sendTestEmail(to).catch((error) => {
    throw new Error(explainEmailProblem(error));
  });
  console.log("Email works. The test message is on its way; look in the spam folder if you don't see it in a minute.");
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
